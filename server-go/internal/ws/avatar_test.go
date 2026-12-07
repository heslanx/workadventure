package ws

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"google.golang.org/protobuf/types/known/wrapperspb"

	"github.com/workadventure/workadventure/server-go/internal/admin"
	"github.com/workadventure/workadventure/server-go/internal/auth"
	"github.com/workadventure/workadventure/server-go/internal/core"
	pb "github.com/workadventure/workadventure/server-go/internal/pb/messages"
)

type avatarCatalogCall struct {
	index int
	room  string
	uuid  string
}

type avatarCatalogResult struct {
	catalog json.RawMessage
	err     error
}

type avatarTestAdmin struct {
	admin.Admin
	lookup func(context.Context, string, string) (json.RawMessage, error)
	calls  chan avatarCatalogCall
}

func (a *avatarTestAdmin) WokaList(ctx context.Context, room, uuid string) (json.RawMessage, error) {
	if a.calls != nil {
		a.calls <- avatarCatalogCall{room: room, uuid: uuid}
	}
	return a.lookup(ctx, room, uuid)
}

type controlledAvatarAdmin struct {
	admin.Admin
	mu        sync.Mutex
	next      int
	started   chan avatarCatalogCall
	cancelled chan int
	responses []chan avatarCatalogResult
}

func newControlledAvatarAdmin(base admin.Admin, count int) *controlledAvatarAdmin {
	responses := make([]chan avatarCatalogResult, count)
	for i := range responses {
		responses[i] = make(chan avatarCatalogResult, 1)
	}
	return &controlledAvatarAdmin{Admin: base, started: make(chan avatarCatalogCall, count), cancelled: make(chan int, count), responses: responses}
}

func (a *controlledAvatarAdmin) WokaList(ctx context.Context, room, uuid string) (json.RawMessage, error) {
	a.mu.Lock()
	index := a.next
	a.next++
	a.mu.Unlock()
	a.started <- avatarCatalogCall{index: index, room: room, uuid: uuid}
	select {
	case result := <-a.responses[index]:
		return result.catalog, result.err
	case <-ctx.Done():
		a.cancelled <- index
		return nil, ctx.Err()
	}
}

func TestResolveAvatarTexturesValidatesInputAndPreservesRequestOrder(t *testing.T) {
	catalog := json.RawMessage(`{"woka":{"collections":[{"textures":[{"id":"duplicate","url":"https://textures.test/first.png"},{"id":"body","url":"https://textures.test/body.png"}]}]},"eyes":{"collections":[{"textures":[{"id":"duplicate","url":"https://textures.test/second.png"},{"id":"eyes","url":"https://textures.test/eyes.png"}]}]}}`)
	validIDs := []any{"eyes", "duplicate"}
	want := []core.Texture{{ID: "eyes", URL: "https://textures.test/eyes.png"}, {ID: "duplicate", URL: "https://textures.test/first.png"}}
	got, ok := resolveAvatarTextures(validIDs, catalog)
	if !ok || !slices.Equal(got, want) {
		t.Fatalf("requested ids resolve in request order, using the first catalog occurrence: got %+v, valid %v", got, ok)
	}

	cases := []struct {
		name    string
		ids     any
		catalog json.RawMessage
	}{
		{name: "missing catalog", ids: []any{"body"}},
		{name: "empty list", ids: []any{}, catalog: catalog},
		{name: "too many ids", ids: []any{"1", "2", "3", "4", "5", "6", "7", "8"}, catalog: catalog},
		{name: "non-string id", ids: []any{"body", 1}, catalog: catalog},
		{name: "empty id", ids: []any{""}, catalog: catalog},
		{name: "duplicate request id", ids: []any{"body", "body"}, catalog: catalog},
		{name: "missing catalog id", ids: []any{"unknown"}, catalog: catalog},
		{name: "malformed catalog", ids: []any{"body"}, catalog: json.RawMessage(`{"woka":`)},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if textures, valid := resolveAvatarTextures(tc.ids, tc.catalog); valid || textures != nil {
				t.Fatalf("invalid avatar request resolved: %+v", textures)
			}
		})
	}
}

func TestAvatarLengthsUseJavaScriptUTF16CodeUnits(t *testing.T) {
	boundary := strings.Repeat("😀", avatarTextureMaxUnits/2)
	if !validAvatarTextureIDs([]any{boundary}) {
		t.Fatal("128 non-BMP characters occupy exactly the allowed 256 UTF-16 code units")
	}
	if validAvatarTextureIDs([]any{boundary + "😀"}) {
		t.Fatal("129 non-BMP characters exceed the 256 UTF-16 code-unit limit")
	}

	validRequestID := strings.Repeat("😀", avatarRequestIDMax/2)
	if _, _, ok := parseAvatarRequest(fmt.Sprintf(`{"requestId":%q,"textureIds":["body"]}`, validRequestID)); !ok {
		t.Fatal("64 non-BMP characters occupy exactly the allowed 128 UTF-16 code units")
	}
	tooLongRequestID := validRequestID + "😀"
	if _, _, ok := parseAvatarRequest(fmt.Sprintf(`{"requestId":%q,"textureIds":["body"]}`, tooLongRequestID)); ok {
		t.Fatal("65 non-BMP characters exceed the 128 UTF-16 code-unit limit")
	}
}

func TestAvatarRequestAcknowledgesValidationRejectionWithoutCatalogLookup(t *testing.T) {
	h := newHarness(t)
	calls := make(chan avatarCatalogCall, 1)
	h.srv.admin = &avatarTestAdmin{Admin: h.srv.admin, calls: calls, lookup: func(context.Context, string, string) (json.RawMessage, error) {
		return nil, nil
	}}
	alice := h.dialAs(auth.Token{Identifier: "alice"}, "c-alice")

	setAvatarVariable(alice, avatarAckVariableName, `{"requestId":"echo","textures":[]}`, false)
	ack := sendAvatarRequest(alice, "invalid-list", []any{"", "body"})
	if string(ack["requestId"]) != `"invalid-list"` || ack["textures"] != nil {
		t.Fatalf("invalid texture IDs receive a negative ack without textures, got %s", ack)
	}
	select {
	case call := <-calls:
		t.Fatalf("invalid input or an acknowledgement must not fetch the catalog: %+v", call)
	default:
	}

	oversized := fmt.Sprintf(`{"requestId":"oversized","textureIds":["body"],"padding":%q}`, strings.Repeat("x", avatarRequestMaxUnits))
	setAvatarVariable(alice, avatarVariableName, oversized, false)
	ack = waitAvatarAck(alice, "oversized")
	if ack["textures"] != nil {
		t.Fatalf("oversized avatar request must be rejected, got %s", ack)
	}
	select {
	case call := <-calls:
		t.Fatalf("oversized input must not fetch the catalog: %+v", call)
	default:
	}
}

func TestAvatarRequestAcknowledgesResolvedTexturesAndPropagatesToRoomAndSpace(t *testing.T) {
	h := newHarness(t)
	catalog := json.RawMessage(`{"body":{"collections":[{"textures":[{"id":"body-a","url":"https://textures.test/body.png"}]}]},"eyes":{"collections":[{"textures":[{"id":"eyes-a","url":"https://textures.test/eyes.png"}]}]}}`)
	calls := make(chan avatarCatalogCall, 1)
	h.srv.admin = &avatarTestAdmin{Admin: h.srv.admin, calls: calls, lookup: func(context.Context, string, string) (json.RawMessage, error) {
		return catalog, nil
	}}
	alice := h.dialAs(auth.Token{Identifier: "alice"}, "c-alice")
	bob := h.dialAs(auth.Token{Identifier: "bob"}, "c-bob")
	const space = "meeting"
	alice.joinSpace(1, space)
	bob.joinSpace(1, space)
	watchSpaceClient(bob, space)
	bob.waitFor("the initial space user list", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) bool {
		return sub.GetInitSpaceUsersMessage() != nil
	})

	setAvatarRequest(alice, "request-1", []any{"eyes-a", "body-a"})
	ack := waitAvatarAck(alice, "request-1")
	wantAck := `[{"id":"eyes-a","url":"https://textures.test/eyes.png"},{"id":"body-a","url":"https://textures.test/body.png"}]`
	if string(ack["textures"]) != wantAck {
		t.Fatalf("success ack contains ordered resolved textures, got %s", ack)
	}
	select {
	case call := <-calls:
		if call.room != roomURL || call.uuid != "alice" {
			t.Fatalf("catalog lookup uses the current room and user identity, got %+v", call)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("catalog lookup did not run")
	}

	// The room and the space are separate actors: their events reach bob in either order.
	var variable *pb.PlayerDetailsUpdatedMessage
	var update *pb.UpdateSpaceUserPusherToFrontMessage
	expect(bob, 3*time.Second, "the public room avatar variable and the space character-texture update", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) (struct{}, bool) {
		if details := sub.GetPlayerDetailsUpdatedMessage(); details.GetDetails().GetSetVariable().GetName() == avatarVariableName {
			variable = details
		}
		if value := sub.GetUpdateSpaceUserMessage(); slices.Contains(value.GetUpdateMask().GetPaths(), "characterTextures") {
			update = value
		}
		return struct{}{}, variable != nil && update != nil
	})
	if variable.GetDetails().GetSetVariable().GetValue() != string(wantAck) {
		t.Fatalf("room receives a public avatar variable with resolved IDs and URLs, got %s", variable.GetDetails().GetSetVariable().GetValue())
	}
	if update.GetUser().GetSpaceUserId() != roomURL+"_"+fmt.Sprint(alice.userID) || len(update.GetUser().GetCharacterTextures()) != 2 ||
		update.GetUser().GetCharacterTextures()[0].GetId() != "eyes-a" || update.GetUser().GetCharacterTextures()[1].GetId() != "body-a" ||
		!slices.Equal(update.GetUpdateMask().GetPaths(), []string{"characterTextures"}) {
		t.Fatalf("space receives a complete ordered texture replacement with its field mask, got %v", update)
	}
}

func TestStaleAvatarCatalogResultIsRejected(t *testing.T) {
	h := newHarness(t)
	controlled := newControlledAvatarAdmin(h.srv.admin, 2)
	h.srv.admin = controlled
	alice := h.dialAs(auth.Token{Identifier: "alice"}, "c-alice")
	bob := h.dialAs(auth.Token{Identifier: "bob"}, "c-bob")
	const space = "meeting"
	alice.joinSpace(1, space)
	bob.joinSpace(1, space)
	watchSpaceClient(bob, space)
	bob.waitFor("the initial space user list", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) bool {
		return sub.GetInitSpaceUsersMessage() != nil
	})

	setAvatarRequest(alice, "older", []any{"body-old"})
	first := waitAvatarCatalogCall(t, controlled)
	setAvatarRequest(alice, "newer", []any{"body-new"})
	second := waitAvatarCatalogCall(t, controlled)
	if first.index != 0 || second.index != 1 || first.room != roomURL || first.uuid != "alice" || second.room != roomURL || second.uuid != "alice" {
		t.Fatalf("both requests use the same room and user, got %+v then %+v", first, second)
	}

	select {
	case index := <-controlled.cancelled:
		if index != first.index {
			t.Fatalf("the newer request cancels the older lookup, but lookup %d was cancelled", index)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("the older catalog lookup is still running after a newer request started")
	}
	if ack := waitAvatarAck(alice, "older"); ack["textures"] != nil {
		t.Fatalf("superseded request is rejected without textures, got %s", ack)
	}

	newCatalog := json.RawMessage(`{"body":{"collections":[{"textures":[{"id":"body-new","url":"https://textures.test/new.png"}]}]}}`)
	controlled.responses[1] <- avatarCatalogResult{catalog: newCatalog}
	ack := waitAvatarAck(alice, "newer")
	if ack["textures"] == nil {
		t.Fatalf("latest request should succeed, got %s", ack)
	}
	variable := expect(bob, 3*time.Second, "the latest public avatar variable", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) (*pb.PlayerDetailsUpdatedMessage, bool) {
		details := sub.GetPlayerDetailsUpdatedMessage()
		return details, details.GetDetails().GetSetVariable().GetName() == avatarVariableName
	})
	if !strings.Contains(variable.GetDetails().GetSetVariable().GetValue(), "body-new") {
		t.Fatalf("the room receives the newer textures, got %s", variable.GetDetails().GetSetVariable().GetValue())
	}
	assertNoAvatarVariable(t, bob, 100*time.Millisecond)
}

func TestClearingAvatarStateCancelsTheLookupInFlight(t *testing.T) {
	s := &Session{}
	lookup, cancel, _, ok := avatarStateOf(s).begin(context.Background(), time.Now().Add(time.Hour))
	if !ok {
		t.Fatal("an open session starts a lookup")
	}
	defer cancel()
	clearAvatarState(s)
	select {
	case <-lookup.Done():
	default:
		t.Fatal("ending the session cancels its avatar catalog lookup")
	}
}

// A reserved avatar name is a request to the server, never a player variable: it reaches no other player, no other
// tab of the same player, and no storage, while the rest of the same message still applies.
func TestReservedAvatarVariablesStayOutOfTheRoomStorageAndOtherTabs(t *testing.T) {
	h := newHarness(t)
	logged := auth.Token{Identifier: "alice@example.com", AccessToken: "at"}
	alice := h.dialAs(logged, "c-alice")
	otherTab := h.dialTab(logged, "c-alice-2", "tab-2")
	bob := h.dialAs(auth.Token{Identifier: "bob"}, "c-bob")

	forged := func(name, value string, outline *wrapperspb.UInt32Value) {
		alice.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_SetPlayerDetailsMessage{SetPlayerDetailsMessage: &pb.SetPlayerDetailsMessage{
			OutlineColor: outline, SetVariable: &pb.SetPlayerVariableMessage{Name: name, Value: value, Public: true, Persist: true},
		}}})
	}
	forged(avatarVariableName, `{"requestId":"forged","textureIds":[""]}`, nil)
	forged(avatarAckVariableName, `{"requestId":"echo","textures":[{"id":"x","url":"https://evil.test/x.png"}]}`, nil)
	forged(avatarVariableName, `{"requestId":"with-outline","textureIds":[""]}`, wrapperspb.UInt32(7))
	alice.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_SetPlayerDetailsMessage{SetPlayerDetailsMessage: &pb.SetPlayerDetailsMessage{
		SetVariable: &pb.SetPlayerVariableMessage{Name: "marker", Value: `"done"`, Public: true, Persist: true},
	}}})

	for _, requestID := range []string{"forged", "with-outline"} {
		if ack := waitAvatarAck(alice, requestID); ack["textures"] != nil {
			t.Fatalf("an invalid avatar request is rejected, got %s", ack)
		}
	}
	seenByBob := playerDetailsBeforeMarker(bob, "marker")
	for name, seen := range map[string][]*pb.PlayerDetailsUpdatedMessage{"bob": seenByBob, "alice's other tab": playerDetailsBeforeMarker(otherTab, "marker")} {
		for _, details := range seen {
			if variable := details.GetDetails().GetSetVariable(); variable != nil {
				t.Fatalf("%s received reserved variable %q = %s", name, variable.GetName(), variable.GetValue())
			}
		}
	}
	if len(seenByBob) != 1 || seenByBob[0].GetUserId() != alice.userID || seenByBob[0].GetDetails().GetOutlineColor().GetValue() != 7 {
		t.Fatalf("bob sees only the outline that came with a reserved variable, and no empty update: %v", seenByBob)
	}

	if err := h.srv.FlushVariables(context.Background()); err != nil {
		t.Fatal(err)
	}
	stored, _ := h.srv.vars.(interface {
		HGetAll(context.Context, string) (map[string]string, error)
	}).HGetAll(context.Background(), playerKey(logged.Identifier, roomURL))
	if _, ok := stored["marker"]; !ok || len(stored) != 1 {
		t.Fatalf("only the ordinary persistent variable is stored, got %v", stored)
	}
}

// Values stored under a reserved name before the server owned it are not restored on join; other stored values are.
func TestStoredReservedAvatarVariablesAreNotRestored(t *testing.T) {
	h := newHarness(t)
	logged := auth.Token{Identifier: "alice@example.com", AccessToken: "at"}
	key := playerKey(logged.Identifier, roomURL)
	h.srv.varWriter.Set(key, avatarVariableName, `:1:[{"id":"forged","url":"https://evil.test/forged.png"}]`, 0)
	h.srv.varWriter.Set(key, avatarAckVariableName, `:1:{"requestId":"old"}`, 0)
	h.srv.varWriter.Set(key, "color", `:1:"blue"`, 0)
	if err := h.srv.FlushVariables(context.Background()); err != nil {
		t.Fatal(err)
	}
	bob := h.dialAs(auth.Token{Identifier: "bob"}, "c-bob")

	token, _ := h.auth.Create(logged)
	alice := h.dialWithToken(token, logged.Identifier, "c-alice", nil)
	alice.send(join(100, 100))
	joined := expect(alice, 3*time.Second, "roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) (*pb.RoomJoinedMessage, bool) {
		return d.GetRoomJoinedMessage(), d.GetRoomJoinedMessage() != nil
	})
	var restored []string
	for _, v := range joined.GetPlayerVariable() {
		restored = append(restored, v.GetName())
	}
	if !slices.Equal(restored, []string{"color"}) {
		t.Fatalf("only the ordinary stored variable is restored, got %v", restored)
	}
	seen := expect(bob, 3*time.Second, "alice joining", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) (*pb.UserJoinedMessage, bool) {
		return sub.GetUserJoinedMessage(), sub.GetUserJoinedMessage().GetUserUuid() == logged.Identifier
	})
	if vars := seen.GetVariables(); vars["color"] != `"blue"` || len(vars) != 1 {
		t.Fatalf("other players see only the ordinary stored variable, got %v", vars)
	}
}

// An accepted avatar is the player's until another is accepted: a rejected private request does not erase it, and
// players who join later, and the player's announcements, carry the resolved textures.
func TestAcceptedAvatarSurvivesARejectedRequestAndReachesLaterJoinersAndAnnouncements(t *testing.T) {
	h := newHarness(t)
	catalog := json.RawMessage(`{"body":{"collections":[{"textures":[{"id":"body-a","url":"https://textures.test/body.png"}]}]},"eyes":{"collections":[{"textures":[{"id":"eyes-a","url":"https://textures.test/eyes.png"}]}]}}`)
	h.srv.admin = &avatarTestAdmin{Admin: h.srv.admin, lookup: func(context.Context, string, string) (json.RawMessage, error) {
		return catalog, nil
	}}
	alice := h.dialAs(auth.Token{Identifier: "alice", Tags: []string{"admin"}}, "c-alice")
	bob := h.dialAs(auth.Token{Identifier: "bob"}, "c-bob")
	want := []*pb.CharacterTextureMessage{{Id: "eyes-a", Url: "https://textures.test/eyes.png"}, {Id: "body-a", Url: "https://textures.test/body.png"}}
	wantValue := `[{"id":"eyes-a","url":"https://textures.test/eyes.png"},{"id":"body-a","url":"https://textures.test/body.png"}]`

	if ack := sendAvatarRequest(alice, "accepted", []any{"eyes-a", "body-a"}); ack["textures"] == nil {
		t.Fatalf("a catalog avatar is accepted, got %s", ack)
	}
	setAvatarVariable(alice, avatarVariableName, `{"requestId":"private","textureIds":[""]}`, false)
	if ack := waitAvatarAck(alice, "private"); ack["textures"] != nil {
		t.Fatalf("an invalid private request is rejected, got %s", ack)
	}

	carol := h.dialAs(auth.Token{Identifier: "carol"}, "c-carol")
	seen := expect(carol, 3*time.Second, "alice in the room", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) (*pb.UserJoinedMessage, bool) {
		return sub.GetUserJoinedMessage(), sub.GetUserJoinedMessage().GetUserUuid() == "alice"
	})
	if seen.GetVariables()[avatarVariableName] != wantValue {
		t.Fatalf("a later joiner sees the accepted avatar variable, got %v", seen.GetVariables())
	}
	if !texturesEqual(seen.GetCharacterTextures(), want) {
		t.Fatalf("a later joiner sees the accepted textures, got %v", seen.GetCharacterTextures())
	}

	alice.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_PlayGlobalMessage{PlayGlobalMessage: &pb.PlayGlobalMessage{Type: "message", Content: "hello"}}})
	announcement := expect(bob, 3*time.Second, "the announcement", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) (*pb.SendUserMessage, bool) {
		return d.GetSendUserMessage(), d.GetSendUserMessage().GetMessage() == "hello"
	})
	if !texturesEqual(announcement.GetSenderTextures(), want) {
		t.Fatalf("an announcement carries the sender's accepted textures, got %v", announcement.GetSenderTextures())
	}
}

func texturesEqual(got, want []*pb.CharacterTextureMessage) bool {
	return slices.EqualFunc(got, want, func(a, b *pb.CharacterTextureMessage) bool { return a.GetId() == b.GetId() && a.GetUrl() == b.GetUrl() })
}

// dialTab connects and joins as another browser tab of the same player.
func (h *harness) dialTab(tok auth.Token, connectionID, tabID string) *client {
	h.t.Helper()
	token, _ := h.auth.Create(tok)
	c := h.dialWithToken(token, tok.Identifier, connectionID, url.Values{"tabId": {tabID}})
	c.send(join(100, 100))
	c.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })
	return c
}

// playerDetailsBeforeMarker reads c until the public variable marker arrives and returns the other player-detail
// updates read before it.
func playerDetailsBeforeMarker(c *client, marker string) []*pb.PlayerDetailsUpdatedMessage {
	c.t.Helper()
	var seen []*pb.PlayerDetailsUpdatedMessage
	expect(c, 3*time.Second, "the marker variable "+marker, func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) (struct{}, bool) {
		details := sub.GetPlayerDetailsUpdatedMessage()
		if details == nil {
			return struct{}{}, false
		}
		if details.GetDetails().GetSetVariable().GetName() == marker {
			return struct{}{}, true
		}
		seen = append(seen, details)
		return struct{}{}, false
	})
	return seen
}

func setAvatarRequest(c *client, requestID string, textureIDs []any) {
	c.t.Helper()
	value, err := json.Marshal(struct {
		RequestID  string `json:"requestId"`
		TextureIDs []any  `json:"textureIds"`
	}{RequestID: requestID, TextureIDs: textureIDs})
	if err != nil {
		c.t.Fatal(err)
	}
	setAvatarVariable(c, avatarVariableName, string(value), false)
}

func setAvatarVariable(c *client, name, value string, public bool) {
	c.t.Helper()
	c.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_SetPlayerDetailsMessage{SetPlayerDetailsMessage: &pb.SetPlayerDetailsMessage{
		SetVariable: &pb.SetPlayerVariableMessage{Name: name, Value: value, Public: public},
	}}})
}

func sendAvatarRequest(c *client, requestID string, textureIDs []any) map[string]json.RawMessage {
	c.t.Helper()
	setAvatarRequest(c, requestID, textureIDs)
	return waitAvatarAck(c, requestID)
}

func waitAvatarAck(c *client, requestID string) map[string]json.RawMessage {
	c.t.Helper()
	var ack map[string]json.RawMessage
	c.waitFor("avatar acknowledgement "+requestID, func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) bool {
		update := sub.GetPlayerDetailsUpdatedMessage()
		variable := update.GetDetails().GetSetVariable()
		if variable.GetName() != avatarAckVariableName {
			return false
		}
		if err := json.Unmarshal([]byte(variable.GetValue()), &ack); err != nil {
			c.t.Fatalf("invalid avatar acknowledgement JSON %q: %v", variable.GetValue(), err)
		}
		var got string
		if err := json.Unmarshal(ack["requestId"], &got); err != nil || got != requestID {
			return false
		}
		return true
	})
	return ack
}

func waitAvatarCatalogCall(t *testing.T, a *controlledAvatarAdmin) avatarCatalogCall {
	t.Helper()
	select {
	case call := <-a.started:
		return call
	case <-time.After(3 * time.Second):
		t.Fatal("avatar catalog request did not start")
		return avatarCatalogCall{}
	}
}

func assertNoAvatarVariable(t *testing.T, c *client, duration time.Duration) {
	t.Helper()
	deadline := time.Now().Add(duration)
	for time.Until(deadline) > 0 {
		_, subs, err := c.recv(time.Until(deadline))
		if err != nil {
			if errors.Is(err, context.DeadlineExceeded) {
				return
			}
			t.Fatalf("reading after stale avatar rejection: %v", err)
		}
		for _, sub := range subs {
			variable := sub.GetPlayerDetailsUpdatedMessage().GetDetails().GetSetVariable()
			if variable.GetName() == avatarVariableName {
				t.Fatalf("stale avatar variable reached another user: %s", variable.GetValue())
			}
		}
	}
}
