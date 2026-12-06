package ws

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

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
	responses []chan avatarCatalogResult
}

func newControlledAvatarAdmin(base admin.Admin, count int) *controlledAvatarAdmin {
	responses := make([]chan avatarCatalogResult, count)
	for i := range responses {
		responses[i] = make(chan avatarCatalogResult, 1)
	}
	return &controlledAvatarAdmin{Admin: base, started: make(chan avatarCatalogCall, count), responses: responses}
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

	variable := expect(bob, 3*time.Second, "the public room avatar variable", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) (*pb.PlayerDetailsUpdatedMessage, bool) {
		details := sub.GetPlayerDetailsUpdatedMessage()
		return details, details.GetDetails().GetSetVariable().GetName() == avatarVariableName
	})
	if variable.GetDetails().GetSetVariable().GetValue() != string(wantAck) {
		t.Fatalf("room receives a public avatar variable with resolved IDs and URLs, got %s", variable.GetDetails().GetSetVariable().GetValue())
	}
	update := expect(bob, 3*time.Second, "the space character-texture update", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) (*pb.UpdateSpaceUserPusherToFrontMessage, bool) {
		value := sub.GetUpdateSpaceUserMessage()
		return value, slices.Contains(value.GetUpdateMask().GetPaths(), "characterTextures")
	})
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

	oldCatalog := json.RawMessage(`{"body":{"collections":[{"textures":[{"id":"body-old","url":"https://textures.test/old.png"}]}]}}`)
	controlled.responses[0] <- avatarCatalogResult{catalog: oldCatalog}
	ack = waitAvatarAck(alice, "older")
	if ack["textures"] != nil {
		t.Fatalf("superseded request is rejected without textures, got %s", ack)
	}
	assertNoAvatarVariable(t, bob, 100*time.Millisecond)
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
