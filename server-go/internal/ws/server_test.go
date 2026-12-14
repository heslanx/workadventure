package ws

import (
	"context"
	"errors"
	"github.com/workadventure/workadventure/server-go/internal/mapstorage"
	"github.com/workadventure/workadventure/server-go/internal/store"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"google.golang.org/protobuf/proto"

	"github.com/workadventure/workadventure/server-go/internal/admin"
	"github.com/workadventure/workadventure/server-go/internal/auth"
	"github.com/workadventure/workadventure/server-go/internal/config"
	"github.com/workadventure/workadventure/server-go/internal/core"
	"github.com/workadventure/workadventure/server-go/internal/metrics"
	pb "github.com/workadventure/workadventure/server-go/internal/pb/messages"
	"github.com/workadventure/workadventure/server-go/internal/registry"
)

const roomURL = "http://play.test/_/global/maps.test/tests/E2E/empty.json"

type harness struct {
	t     *testing.T
	srv   *Server
	http  *httptest.Server
	auth  *auth.Manager
	rooms *registry.Refs[string, *core.Room]
}

func newHarness(t *testing.T) *harness {
	cfg := &config.Config{ClientDisconnectRetention: 5 * time.Second, SocketIdleTimer: 120 * time.Second, FrontEnv: config.FrontEnv{}}
	adm, err := admin.NewLocal(cfg)
	if err != nil {
		t.Fatal(err)
	}
	h := &harness{t: t, auth: auth.New("secret")}
	h.rooms = registry.NewRefs(func(url string) *core.Room {
		return core.NewRoom(url, core.Config{MinimumDistance: 64, GroupRadius: 48, MaxPerGroup: 4})
	},
		func(r *core.Room) { r.Stop() })
	spaces := registry.NewRefs(core.NewSpace, func(sp *core.Space) { sp.Stop() })
	h.srv = NewServer(cfg, Deps{Auth: h.auth, Admin: adm, Rooms: h.rooms, Spaces: spaces, Maps: mapstorage.New(t.TempDir()), Vars: store.NewMemory(), APIVersion: "test-version"})
	h.http = httptest.NewServer(h.srv)
	t.Cleanup(h.http.Close)
	return h
}

// client is a bot speaking the front's protocol, nonces included.
type client struct {
	t            *testing.T
	conn         *websocket.Conn
	nonce        uint32
	lastReceived uint32
	connectionID string
	token        string
	userID       int32
	unread       []frame // what expect read past the message it waited for, kept for the next one
}

// frame is one message as expect sees it: a direct message or a sub-message of a batch, the other one nil.
type frame struct {
	direct *pb.ServerToClientMessage
	sub    *pb.SubMessage
}

func (h *harness) dial(name, connectionID string, extra url.Values) *client {
	h.t.Helper()
	token, _ := h.auth.Create(auth.Token{Identifier: name})
	return h.dialWithToken(token, name, connectionID, extra)
}

// dialWithToken is dial with a given token: a resume must present the token of the session it resumes.
func (h *harness) dialWithToken(token, name, connectionID string, extra url.Values) *client {
	h.t.Helper()
	q := url.Values{"roomId": {roomURL}, "version": {"test-version"}, "chatID": {""}, "roomName": {"r"}, "cameraState": {"false"},
		"microphoneState": {"false"}, "tabId": {"tab-" + name}, "characterTextureIds": {"male1"}, "connectionId": {connectionID}}
	for k, v := range extra {
		q[k] = v
	}
	u := strings.Replace(h.http.URL, "http", "ws", 1) + "/ws/room?" + q.Encode()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	conn, resp, err := websocket.Dial(ctx, u, &websocket.DialOptions{Subprotocols: []string{token}}) //nolint:bodyclose // coder/websocket closes the handshake's body
	if err != nil {
		h.t.Fatal(err)
	}
	if resp.Header.Get("Sec-WebSocket-Protocol") != token {
		h.t.Fatal("the token must be echoed as the subprotocol, or browsers drop the connection")
	}
	return &client{t: h.t, conn: conn, connectionID: connectionID, token: token}
}

func (c *client) send(m *pb.ClientToServerMessage) {
	c.t.Helper()
	c.nonce++
	b, _ := proto.Marshal(&pb.FrontToPusherWebSocketMessage{Nonce: c.nonce, Message: m})
	if err := c.conn.Write(context.Background(), websocket.MessageBinary, b); err != nil {
		c.t.Fatal(err)
	}
}

// next returns the next server message, flattening batches.
func (c *client) recv(timeout time.Duration) ([]*pb.ServerToClientMessage, []*pb.SubMessage, error) {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	_, data, err := c.conn.Read(ctx)
	if err != nil {
		return nil, nil, err
	}
	var env pb.PusherToFrontWebSocketMessage
	if err := proto.Unmarshal(data, &env); err != nil {
		c.t.Fatal(err)
	}
	if env.Nonce != c.lastReceived+1 {
		c.t.Fatalf("nonce %d after %d: frames must arrive in order, without gap or duplicate", env.Nonce, c.lastReceived)
	}
	c.lastReceived = env.Nonce
	if b := env.Message.GetBatchMessage(); b != nil {
		return nil, b.Payload, nil
	}
	if j := env.Message.GetRoomJoinedMessage(); j != nil {
		c.userID = j.CurrentUserId
	}
	return []*pb.ServerToClientMessage{env.Message}, nil, nil
}

// waitFor reads until match accepts a message.
func (c *client) waitFor(what string, match func(*pb.ServerToClientMessage, *pb.SubMessage) bool) {
	c.t.Helper()
	expect(c, 3*time.Second, what, func(d *pb.ServerToClientMessage, s *pb.SubMessage) (struct{}, bool) { return struct{}{}, match(d, s) })
}

// expect reads c until pick takes a message, and returns what pick took from it. Batches are flattened: pick sees
// either a direct message or one sub-message, the other being nil. What follows the taken message in its batch is
// kept for the next call, so that waiting for one message never loses the one after it.
func expect[T any](c *client, timeout time.Duration, what string, pick func(*pb.ServerToClientMessage, *pb.SubMessage) (T, bool)) T {
	c.t.Helper()
	deadline := time.Now().Add(timeout)
	for {
		for len(c.unread) > 0 {
			f := c.unread[0]
			c.unread = c.unread[1:]
			if v, ok := pick(f.direct, f.sub); ok {
				return v
			}
		}
		if !time.Now().Before(deadline) {
			c.t.Fatalf("timeout waiting for %s", what)
		}
		direct, subs, err := c.recv(time.Until(deadline))
		if err != nil {
			c.t.Fatalf("waiting for %s: %v", what, err)
		}
		for _, d := range direct {
			c.unread = append(c.unread, frame{direct: d})
		}
		for _, s := range subs {
			c.unread = append(c.unread, frame{sub: s})
		}
	}
}

func join(x, y int32) *pb.ClientToServerMessage {
	return &pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_JoinRoomFrontMessage{JoinRoomFrontMessage: &pb.JoinRoomFrontMessage{
		Name: "bot", AvailabilityStatus: pb.AvailabilityStatus_ONLINE,
		PositionMessage: &pb.PositionMessage{X: x, Y: y, Direction: pb.PositionMessage_DOWN},
		ViewportMessage: &pb.ViewportMessage{Left: 0, Top: 0, Right: 1000, Bottom: 1000},
	}}}
}

func moveTo(x, y int32) *pb.ClientToServerMessage {
	return &pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_UserMovesMessage{UserMovesMessage: &pb.UserMovesMessage{
		Position: &pb.PositionMessage{X: x, Y: y}, Viewport: &pb.ViewportMessage{Left: 0, Top: 0, Right: 1000, Bottom: 1000},
	}}}
}

func TestTwoBotsSeeEachOtherMoveAndFormABubble(t *testing.T) {
	h := newHarness(t)
	alice := h.dial("alice", "c-alice", nil)
	alice.waitFor("roomConnected", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomConnectedMessage() != nil })
	alice.send(join(100, 100))
	alice.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })

	bob := h.dial("bob", "c-bob", nil)
	bob.waitFor("roomConnected", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomConnectedMessage() != nil })
	bob.send(join(500, 500))
	bob.waitFor("alice", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		return s.GetUserJoinedMessage().GetUserUuid() == "alice"
	})
	alice.waitFor("bob", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		return s.GetUserJoinedMessage().GetUserUuid() == "bob"
	})

	bob.send(moveTo(110, 100))
	alice.waitFor("bob moving", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		return s.GetUserMovedMessage().GetPosition().GetX() == 110
	})
	alice.waitFor("the bubble space", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetJoinSpaceRequestMessage() != nil })
	bob.waitFor("the bubble", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		return len(s.GetGroupUpdateMessage().GetUserIds()) == 2
	})
}

// A move without a position (or without a viewport) keeps the player where it was, instead of sending it to (0,0).
func TestAMoveWithoutAPositionKeepsTheLastOne(t *testing.T) {
	h := newHarness(t)
	alice := h.dial("alice", "c-alice", nil)
	alice.send(join(100, 100))
	alice.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })
	bob := h.dial("bob", "c-bob", nil)
	bob.send(join(500, 500))
	alice.waitFor("bob", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		return s.GetUserJoinedMessage().GetUserUuid() == "bob"
	})
	bob.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_UserMovesMessage{UserMovesMessage: &pb.UserMovesMessage{
		Viewport: &pb.ViewportMessage{Left: 0, Top: 0, Right: 1000, Bottom: 1000}}}})
	bob.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_UserMovesMessage{UserMovesMessage: &pb.UserMovesMessage{
		Position: &pb.PositionMessage{X: 0, Y: 0}}}})
	time.Sleep(2 * batchDelay) // the moves above would land in their own batch
	bob.send(moveTo(530, 500))
	alice.waitFor("bob's move", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		if mv := s.GetUserMovedMessage(); mv != nil {
			if mv.GetPosition().GetX() != 530 {
				t.Fatalf("bob moved to %v", mv.GetPosition())
			}
			return true
		}
		return false
	})
}

// A join without a position is refused as in the TS: an error, then the connection closes, and nobody joined.
func TestAJoinWithoutAPositionIsRefused(t *testing.T) {
	h := newHarness(t)
	alice := h.dial("alice", "c-alice", nil)
	alice.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_JoinRoomFrontMessage{JoinRoomFrontMessage: &pb.JoinRoomFrontMessage{
		Name: "bot", ViewportMessage: &pb.ViewportMessage{Right: 1000, Bottom: 1000}}}})
	alice.waitFor("the error", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		if d.GetRoomJoinedMessage() != nil {
			t.Fatal("joined without a position")
		}
		return d.GetErrorMessage().GetMessage() == "Missing position message"
	})
	if _, _, err := alice.recv(2 * time.Second); websocket.CloseStatus(err) != statusSessionDestroyed {
		t.Fatalf("expected the connection closed with %d, got %v", statusSessionDestroyed, err)
	}
}

func TestResumeReplaysMissedFramesAndDropsDuplicates(t *testing.T) {
	h := newHarness(t)
	alice := h.dial("alice", "c-alice", nil)
	alice.send(join(100, 100))
	alice.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })

	// Alice's network drops; meanwhile Bob arrives.
	_ = alice.conn.CloseNow()
	time.Sleep(100 * time.Millisecond)
	bob := h.dial("bob", "c-bob", nil)
	bob.send(join(900, 900))
	bob.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })
	time.Sleep(3 * batchDelay) // let the batch announcing Bob to Alice be sent into the void

	resumed := h.dialWithToken(alice.token, "alice", "c-alice", url.Values{"lastReceivedNonce": {strconv.Itoa(int(alice.lastReceived))}})
	resumed.lastReceived = alice.lastReceived
	resumed.nonce = alice.nonce
	// The front resends what it is not sure we received: the server must drop it (nonce already seen).
	resumed.nonce--
	resumed.send(join(100, 100))
	resumed.waitFor("bob, missed while away", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		return s.GetUserJoinedMessage().GetUserUuid() == "bob"
	})
	st, _ := mustRoom(t, h).Stats(context.Background())
	if st.Users != 2 {
		t.Fatalf("the resent join must have been ignored: %+v", st)
	}
}

// Once the process's resume budget is spent, a new session keeps no frame: after a drop it reconnects from scratch.
func TestPastTheResumeBudgetANewSessionCannotResume(t *testing.T) {
	h := newHarness(t)
	h.srv.resumeBudget.max = 1
	bob := h.dial("bob", "c-bob", nil) // its first frames spend the budget
	bob.send(join(900, 900))
	bob.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })
	alice := h.dial("alice", "c-alice", nil)
	alice.send(join(100, 100))
	alice.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })
	_ = alice.conn.CloseNow()
	// She says she missed her last frame: with a buffer, it would be replayed.
	resumed := h.dialWithToken(alice.token, "alice", "c-alice", url.Values{"lastReceivedNonce": {strconv.Itoa(int(alice.lastReceived) - 1)}})
	if _, _, err := resumed.recv(2 * time.Second); websocket.CloseStatus(err) != websocket.StatusPolicyViolation {
		t.Fatalf("expected the resume refused (1008), got %v", err)
	}
}

// A resume the server cannot replay is refused without touching the session (PusherWebSocket.replaceSocket closes only
// the new socket): the live connection keeps working.
func TestARefusedResumeLeavesTheLiveConnectionAlone(t *testing.T) {
	h := newHarness(t)
	alice := h.dialAs(auth.Token{Identifier: "alice"}, "c-alice")
	ahead := h.dialWithToken(alice.token, "alice", "c-alice", url.Values{"lastReceivedNonce": {strconv.Itoa(int(alice.lastReceived) + 100)}})
	if _, _, err := ahead.recv(2 * time.Second); websocket.CloseStatus(err) != websocket.StatusPolicyViolation {
		t.Fatalf("expected the resume refused (1008), got %v", err)
	}
	h.dialAs(auth.Token{Identifier: "bob"}, "c-bob")
	alice.waitFor("bob, on the connection that was working", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		return s.GetUserJoinedMessage().GetUserUuid() == "bob"
	})
}

// A refused resume leaves the reconnection window running: the retained session still ends when it passes.
func TestARefusedResumeLeavesTheReconnectionWindowRunning(t *testing.T) {
	h := newHarness(t)
	h.srv.cfg.ClientDisconnectRetention = 300 * time.Millisecond
	alice := h.dialAs(auth.Token{Identifier: "alice"}, "c-alice")
	_ = alice.conn.CloseNow()
	time.Sleep(100 * time.Millisecond) // the server sees the drop: the window opens
	ahead := h.dialWithToken(alice.token, "alice", "c-alice", url.Values{"lastReceivedNonce": {strconv.Itoa(int(alice.lastReceived) + 100)}})
	if _, _, err := ahead.recv(2 * time.Second); websocket.CloseStatus(err) != websocket.StatusPolicyViolation {
		t.Fatalf("expected the resume refused (1008), got %v", err)
	}
	for deadline := time.Now().Add(3 * time.Second); len(h.rooms.Keys()) > 0; time.Sleep(20 * time.Millisecond) {
		if time.Now().After(deadline) {
			t.Fatal("the room is still held after the window")
		}
	}
}

// The client's normal close ends the session at once (PusherRoomSocketController close, closePermanently): a resume
// right after it is refused, instead of taking over a session whose destruction is on its way and then being closed.
func TestAResumeRightAfterANormalCloseIsRefused(t *testing.T) {
	h := newHarness(t)
	alice := h.dialAs(auth.Token{Identifier: "alice"}, "c-alice")
	s, _ := h.srv.retained.Get("c-alice")
	s.t.mu.Lock()
	old := s.t.cur
	s.t.mu.Unlock()
	conn, client := acceptedConn(t)
	s.transportClosed(old, websocket.CloseError{Code: websocket.StatusNormalClosure}) // what old's reader does on the close
	s.resume(conn, alice.lastReceived)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_, _, err := client.Read(ctx)
	if websocket.CloseStatus(err) != websocket.StatusPolicyViolation {
		t.Fatalf("expected the resume refused (1008), got %v", err)
	}
}

// A resume that comes while the first socket of its session is being set up either takes the session over, with its
// frames, or is refused: it is never left with a reader and nothing to read. Stress: the window is microseconds.
func TestAResumeDuringTheSessionsStartIsNeverLeftSilent(t *testing.T) {
	h := newHarness(t)
	token, _ := h.auth.Create(auth.Token{Identifier: "alice"})
	base := strings.Replace(h.http.URL, "http", "ws", 1) + "/ws/room?"
	dial := func(q url.Values) (*websocket.Conn, error) {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		c, _, err := websocket.Dial(ctx, base+q.Encode(), &websocket.DialOptions{Subprotocols: []string{token}}) //nolint:bodyclose // coder/websocket closes the handshake's body
		return c, err
	}
	for i := range 400 {
		q := url.Values{"roomId": {roomURL}, "version": {"test-version"}, "chatID": {""}, "roomName": {"r"}, "cameraState": {"false"},
			"microphoneState": {"false"}, "tabId": {"tab"}, "characterTextureIds": {"male1"}, "connectionId": {"c-" + strconv.Itoa(i)}}
		resume := url.Values{"lastReceivedNonce": {"0"}}
		for k, v := range q {
			resume[k] = v
		}
		first := make(chan *websocket.Conn, 1)
		go func() {
			c, _ := dial(q)
			first <- c
		}()
		time.Sleep(time.Duration(i%20) * 25 * time.Microsecond) // spread the resume over the first socket's setup
		r, err := dial(resume)
		if err != nil {
			t.Fatal(err)
		}
		ctx, cancel := context.WithTimeout(context.Background(), time.Second)
		_, _, err = r.Read(ctx)
		cancel()
		if err != nil && websocket.CloseStatus(err) != websocket.StatusPolicyViolation {
			t.Errorf("resume %d: neither frames nor a refusal: %v", i, err)
		}
		_ = r.CloseNow()
		if c := <-first; c != nil {
			_ = c.CloseNow()
		}
	}
}

// acceptedConn returns both ends of a new WebSocket connection: the one a server accepted, and the client's.
func acceptedConn(t *testing.T) (server, client *websocket.Conn) {
	t.Helper()
	accepted := make(chan *websocket.Conn, 1)
	hs := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if c, err := websocket.Accept(w, r, nil); err == nil {
			accepted <- c
		}
	}))
	t.Cleanup(hs.Close)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	client, _, err := websocket.Dial(ctx, strings.Replace(hs.URL, "http", "ws", 1), nil) //nolint:bodyclose // coder/websocket closes the handshake's body
	if err != nil {
		t.Fatal(err)
	}
	server = <-accepted
	t.Cleanup(func() { _ = client.CloseNow(); _ = server.CloseNow() })
	return server, client
}

func TestResumeOfAnUnknownConnectionIsRefused(t *testing.T) {
	h := newHarness(t)
	c := h.dial("alice", "never-seen", url.Values{"lastReceivedNonce": {"3"}})
	_, _, err := c.recv(2 * time.Second)
	if websocket.CloseStatus(err) != websocket.StatusPolicyViolation {
		t.Fatalf("expected 1008, got %v", err)
	}
}

// The front renews its token while away: the resume misses the fast path, passes the checks, and still takes over
// the session, with what it missed.
func TestAResumeWithARenewedTokenTakesOverTheSession(t *testing.T) {
	h := newHarness(t)
	alice := h.dialAs(auth.Token{Identifier: "alice"}, "c-alice")
	_ = alice.conn.CloseNow()
	time.Sleep(100 * time.Millisecond)
	h.dialAs(auth.Token{Identifier: "bob"}, "c-bob")
	time.Sleep(3 * batchDelay) // let the batch announcing Bob to Alice be sent into the void

	renewed, _ := h.auth.Create(auth.Token{Identifier: "alice", Locale: "fr"})
	if renewed == alice.token {
		t.Fatal("the renewed token must differ")
	}
	resumed := h.dialWithToken(renewed, "alice", "c-alice", url.Values{"lastReceivedNonce": {strconv.Itoa(int(alice.lastReceived))}})
	resumed.lastReceived = alice.lastReceived
	resumed.waitFor("bob, missed while away", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		return s.GetUserJoinedMessage().GetUserUuid() == "bob"
	})
	if st, _ := mustRoom(t, h).Stats(context.Background()); st.Users != 2 {
		t.Fatalf("the same session goes on, no second Alice: %+v", st)
	}
}

// Another user naming Alice's connection id does not take over her session.
func TestAResumeOfAnotherUsersSessionIsRefused(t *testing.T) {
	h := newHarness(t)
	h.dialAs(auth.Token{Identifier: "alice"}, "c-alice")
	mallory := h.dial("mallory", "c-alice", url.Values{"lastReceivedNonce": {"1"}})
	_, _, err := mallory.recv(2 * time.Second)
	var ce websocket.CloseError
	if !errors.As(err, &ce) || ce.Code != websocket.StatusPolicyViolation || ce.Reason != "Cannot replace socket: user UUID mismatch" {
		t.Fatalf("expected 1008 user UUID mismatch, got %v", err)
	}
	if st, _ := mustRoom(t, h).Stats(context.Background()); st.Users != 1 {
		t.Fatalf("Alice stays: %+v", st)
	}
}

// A session being destroyed cannot be resumed: the resume gets the regular checks (here a new version), not a bare
// 1008 from the fast path.
func TestAResumeOfASessionBeingDestroyedGetsTheChecks(t *testing.T) {
	h := newHarness(t)
	alice := h.dialAs(auth.Token{Identifier: "alice"}, "c-alice")
	s, ok := h.srv.retained.Get("c-alice")
	if !ok {
		t.Fatal("alice's session is retained")
	}
	s.t.shutdown() // the start of destroy: still retained until its end
	t.Cleanup(func() { _ = alice.conn.CloseNow(); s.cancel() })

	c := h.dialWithToken(alice.token, "alice", "c-alice", url.Values{"version": {"old"}, "lastReceivedNonce": {strconv.Itoa(int(alice.lastReceived))}})
	c.lastReceived = alice.lastReceived
	direct, _, err := c.recv(2 * time.Second)
	if err != nil || direct[0].GetErrorScreenMessage().GetCode().GetValue() != "NEW_VERSION" {
		t.Fatalf("got %v %v", direct, err)
	}
}

func TestWrongVersionGetsTheRefreshScreen(t *testing.T) {
	h := newHarness(t)
	c := h.dial("alice", "c", url.Values{"version": {"old"}})
	direct, _, err := c.recv(2 * time.Second)
	if err != nil || direct[0].GetErrorScreenMessage().GetCode().GetValue() != "NEW_VERSION" {
		t.Fatalf("got %v %v", direct, err)
	}
	screen := direct[0].GetErrorScreenMessage()
	if screen.ImageLogo != nil || screen.GetImage().GetValue() != "/resources/icons/new_version.png" ||
		screen.GetDetails().GetValue() != "A new version is available. Please refresh your window" ||
		screen.GetButtonTitle().GetValue() != "Refresh" || screen.GetTimeToRetry().GetValue() != 999999 ||
		!screen.GetCanRetryManual().GetValue() {
		t.Fatalf("NEW_VERSION screen = %+v", screen)
	}
	if _, _, err := c.recv(2 * time.Second); websocket.CloseStatus(err) != websocket.StatusNormalClosure {
		t.Fatalf("expected a normal close after the error, got %v", err)
	}
}

func TestResumedConnectionRefusedOnNewVersionUsesNextNonce(t *testing.T) {
	h := newHarness(t)
	c := h.dial("alice", "never-seen", url.Values{"version": {"old"}, "lastReceivedNonce": {"41"}})
	c.lastReceived = 41
	direct, _, err := c.recv(2 * time.Second)
	if err != nil || direct[0].GetErrorScreenMessage().GetCode().GetValue() != "NEW_VERSION" {
		t.Fatalf("got %v %v", direct, err)
	}
}

// lastReceivedNonce reads as JavaScript's Number() reads it in parseReconnectNonce.
func TestTheLastReceivedNonceReadsAsTheTSReadsIt(t *testing.T) {
	for raw, want := range map[string]uint32{"41": 41, "41.0": 41, "4.1e1": 41, "0x29": 41, "0B101": 5, "0o7": 7, "+41": 41,
		" 41\t": 41, "\u00a041\uFEFF": 41, "-0": 0, " ": 0, "1.": 1, "4294967295": 4294967295} {
		if got, ok := parseNonce(raw); !ok || got != want {
			t.Errorf("%q: got %d %v, want %d", raw, got, ok, want)
		}
	}
	for _, raw := range []string{"41.5", "-1", "abc", "1e", "Infinity", "NaN", "0x", "-0x29", "1_000", "0x1_0", "4294967296", "1e999", "\u008541"} {
		if got, ok := parseNonce(raw); ok {
			t.Errorf("%q: got %d, want a refusal", raw, got)
		}
	}
}

// The admin refuses a resuming client: its error screen comes numbered after the client's last frame, "41.0" being 41.
func TestAnAdminRefusalOfAResumeComesAfterTheClientsLastFrame(t *testing.T) {
	h := newHarness(t)
	h.srv.admin = bannedWorld{h.srv.admin}
	token, _ := h.auth.Create(auth.Token{Identifier: "eve"})
	eve := h.dialWithToken(token, "eve", "c-eve", url.Values{"lastReceivedNonce": {"41.0"}})
	eve.lastReceived = 41 // recv checks that the error comes as nonce 42
	direct, _, err := eve.recv(2 * time.Second)
	if err != nil || direct[0].GetErrorScreenMessage().GetCode().GetValue() != "USER_BANNED" {
		t.Fatalf("got %v %v", direct, err)
	}
}

func TestClosingTheTabFreesTheRoom(t *testing.T) {
	h := newHarness(t)
	alice := h.dial("alice", "c-alice", nil)
	alice.send(join(100, 100))
	alice.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })
	_ = alice.conn.Close(websocket.StatusNormalClosure, "Page unloading")
	deadline := time.Now().Add(3 * time.Second)
	for h.rooms.Len() != 0 || h.srv.RetainedSessions() != 0 {
		if time.Now().After(deadline) {
			t.Fatalf("room or session still alive: rooms=%d sessions=%d", h.rooms.Len(), h.srv.RetainedSessions())
		}
		time.Sleep(10 * time.Millisecond)
	}
}

func mustRoom(t *testing.T, h *harness) *core.Room {
	r, ok := h.rooms.Get(roomURL)
	if !ok {
		t.Fatal("no room")
	}
	return r
}

func (c *client) query(id int32, q *pb.QueryMessage) {
	q.Id = id
	c.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_QueryMessage{QueryMessage: q}})
}

func TestBubbleSpaceAnswersThenStartsWebRTC(t *testing.T) {
	h := newHarness(t)
	alice := h.dial("alice", "c-alice", nil)
	alice.send(join(100, 100))
	var bubble string
	alice.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })
	bob := h.dial("bob", "c-bob", nil)
	bob.send(join(110, 100))
	bob.waitFor("the bubble space", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		bubble = d.GetJoinSpaceRequestMessage().GetSpaceName()
		return bubble != ""
	})
	alice.waitFor("the bubble space", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetJoinSpaceRequestMessage() != nil })

	props := []string{"cameraState", "microphoneState", "screenSharingState"}
	for i, c := range []*client{alice, bob} {
		c.query(int32(10+i), &pb.QueryMessage{Query: &pb.QueryMessage_JoinSpaceQuery{JoinSpaceQuery: &pb.JoinSpaceQuery{SpaceName: bubble, PropertiesToSync: props}}})
		c.waitFor("the join answer", func(d *pb.ServerToClientMessage, s *pb.SubMessage) bool {
			if s.GetPrivateEvent() != nil {
				t.Fatal("a space message arrived before the join answer")
			}
			return strings.HasSuffix(d.GetAnswerMessage().GetJoinSpaceAnswer().GetSpaceUserId(), "_"+strconv.Itoa(int(c.userID)))
		})
		c.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_AddSpaceFilterMessage{AddSpaceFilterMessage: &pb.AddSpaceFilterMessage{
			SpaceFilterMessage: &pb.SpaceFilterMessage{SpaceName: bubble}}}})
	}
	bob.waitFor("both members", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		return len(s.GetInitSpaceUsersMessage().GetUsers()) == 2
	})
	// Who initiates depends on which of the two filters the space processed last: either is fine.
	alice.waitFor("the WebRTC start", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		start := s.GetPrivateEvent().GetSpaceEvent().GetWebRtcStartMessage()
		return start != nil && start.GetUserId() == strings.Replace(start.GetUserId(), "_"+strconv.Itoa(int(alice.userID)), "", 1) &&
			s.GetPrivateEvent().GetSpaceName() == bubble
	})
}

func TestOneClientCannotCreateSpacesWithoutLimit(t *testing.T) {
	h := newHarness(t)
	alice := h.dial("alice", "c-alice", nil)
	alice.send(join(100, 100))
	alice.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })
	for i := 0; i <= maxSpacesPerSession; i++ {
		alice.query(int32(i+1), &pb.QueryMessage{Query: &pb.QueryMessage_JoinSpaceQuery{JoinSpaceQuery: &pb.JoinSpaceQuery{SpaceName: "s" + strconv.Itoa(i)}}})
	}
	alice.waitFor("the refusal", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		a := d.GetAnswerMessage()
		return a.GetId() == maxSpacesPerSession+1 && a.GetError().GetMessage() == "Too many spaces joined"
	})
	if n := h.srv.spaces.Len(); n != maxSpacesPerSession {
		t.Fatalf("%d spaces alive", n)
	}
}

// Within one batch window, a client receives only the last position of each player.
func TestABatchCarriesOnlyTheLastPositionOfEachPlayer(t *testing.T) {
	h := newHarness(t)
	alice := h.dial("alice", "c-alice", nil)
	alice.send(join(100, 100))
	alice.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })
	bob := h.dial("bob", "c-bob", nil)
	bob.send(join(500, 500))
	alice.waitFor("bob", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		return s.GetUserJoinedMessage().GetUserUuid() == "bob"
	})
	time.Sleep(2 * batchDelay) // start from an empty batch
	const movedType = "userMovedMessage"
	beforeCount := wsCounterValue(t, metrics.SubMessagesTotal.WithLabelValues(movedType))
	beforeBytes := wsCounterValue(t, metrics.SubMessagesBytesTotal.WithLabelValues(movedType))

	for _, x := range []int32{510, 520, 530} {
		bob.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_UserMovesMessage{UserMovesMessage: &pb.UserMovesMessage{
			Position: &pb.PositionMessage{X: x, Y: 500, Moving: true}, Viewport: &pb.ViewportMessage{Left: 0, Top: 0, Right: 1000, Bottom: 1000},
		}}})
	}
	var seen []int32
	var received *pb.UserMovedMessage
	alice.waitFor("bob's last position", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		if moved := s.GetUserMovedMessage(); moved != nil {
			received = moved
			seen = append(seen, moved.GetPosition().GetX())
			return moved.GetPosition().GetX() == 530
		}
		return false
	})
	if len(seen) != 1 {
		t.Fatalf("the three moves fell in one batch window, alice should see only the last one: %v", seen)
	}
	if got := wsCounterValue(t, metrics.SubMessagesTotal.WithLabelValues(movedType)); got != beforeCount+1 {
		t.Fatalf("writer counted %v user-moved entries, want %v", got-beforeCount, 1)
	}
	wantBytes := len(core.NewMsg(core.UserMoved{UserID: received.GetUserId(), Position: toPosition(received.GetPosition())}, true).Bytes(encodeShared))
	if got := wsCounterValue(t, metrics.SubMessagesBytesTotal.WithLabelValues(movedType)); got != beforeBytes+float64(wantBytes) {
		t.Fatalf("writer counted %v encoded bytes, want %d", got-beforeBytes, wantBytes)
	}
}

func TestAnAbortedJoinLeavesTheSpace(t *testing.T) {
	h := newHarness(t)
	alice := h.dial("alice", "c-alice", nil)
	alice.send(join(100, 100))
	alice.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })
	bob := h.dial("bob", "c-bob", nil)
	bob.send(join(500, 500))
	bob.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })
	for _, c := range []*client{alice, bob} {
		c.query(7, &pb.QueryMessage{Query: &pb.QueryMessage_JoinSpaceQuery{JoinSpaceQuery: &pb.JoinSpaceQuery{SpaceName: "meeting"}}})
		c.waitFor("the join answer", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
			return d.GetAnswerMessage().GetJoinSpaceAnswer() != nil
		})
	}
	bob.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_AddSpaceFilterMessage{AddSpaceFilterMessage: &pb.AddSpaceFilterMessage{
		SpaceFilterMessage: &pb.SpaceFilterMessage{SpaceName: "meeting"}}}})
	bob.waitFor("alice in the space", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool {
		return len(s.GetInitSpaceUsersMessage().GetUsers()) == 2
	})
	// Alice walked out of the area before her front got the answer: it aborts the query instead of leaving.
	alice.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_AbortQueryMessage{AbortQueryMessage: &pb.AbortQueryMessage{Id: 7}}})
	bob.waitFor("alice out of the space", func(_ *pb.ServerToClientMessage, s *pb.SubMessage) bool { return s.GetRemoveSpaceUserMessage() != nil })
}

func TestTheAdminTalksToThePlayersOfARoom(t *testing.T) {
	h := newHarness(t)
	h.srv.cfg.AdminAPIToken = "admin-token"
	alice := h.dial("alice", "c-alice", nil)
	alice.send(join(100, 100))
	alice.waitFor("roomJoined", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRoomJoinedMessage() != nil })
	post := func(handler func(http.ResponseWriter, *http.Request), body string) int {
		r := httptest.NewRequest("POST", "/", strings.NewReader(body))
		r.Header.Set("Authorization", "admin-token")
		w := httptest.NewRecorder()
		handler(w, r)
		return w.Code
	}
	if post(h.srv.AdminMessage, `{"text":"Closing in 5 minutes","type":"message","targets":["`+roomURL+`","http://nobody.test/r"]}`) != 200 {
		t.Fatal("message")
	}
	alice.waitFor("the admin's text", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		m := d.GetSendUserMessage()
		if m.GetMessage() != "Closing in 5 minutes" {
			return false
		}
		if m.GetType() != "message" || m.GetSenderName() != "" || m.GetJoinUrl() != "" {
			t.Fatalf("a text of the admin API has the type the front displays, and no sender: %v", m)
		}
		return true
	})
	post(h.srv.AdminMessage, `{"text":"","type":"capacity","targets":["`+roomURL+`"]}`)
	alice.waitFor("the world-full warning", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetWorldFullWarningMessage() != nil })
	post(h.srv.ExternalModuleEvent, `{"data":{"roomId":"`+roomURL+`","moduleId":"calendar","recipientUuid":"alice","message":{"event":"x"}}}`)
	alice.waitFor("the module's message", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		return d.GetExternalModuleMessage().GetModuleId() == "calendar"
	})
	post(h.srv.RoomRefresh, `{"roomId":"`+roomURL+`"}`)
	alice.waitFor("the refresh", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool { return d.GetRefreshRoomMessage() != nil })
	r := httptest.NewRequest("POST", "/", strings.NewReader(`{}`))
	w := httptest.NewRecorder()
	h.srv.RoomRefresh(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatal("the admin token is required")
	}
}
