package ws

import (
	"context"
	"math"
	"testing"

	"github.com/coder/websocket"

	pb "github.com/workadventure/workadventure/server-go/internal/pb/messages"
)

// connectedSession dials and waits for the room-connected frame: the server sends it only after it registered the
// session, while the handshake alone can complete first.
func connectedSession(t *testing.T, h *harness, name string) (*client, *Session) {
	t.Helper()
	c := h.dial(name, "", nil)
	c.waitFor("room connected", func(message *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		return message.GetRoomConnectedMessage() != nil
	})
	return c, sessionForUser(t, h, name)
}

func TestNewSessionUsesConfiguredResumeStoreMessageLimit(t *testing.T) {
	for _, test := range []struct {
		name                 string
		configured           int
		minFrames, maxFrames int
	}{
		{name: "positive limit", configured: 2, minFrames: 2, maxFrames: 2},
		{name: "zero is unlimited", configured: 0, minFrames: 5, maxFrames: math.MaxInt},
	} {
		t.Run(test.name, func(t *testing.T) {
			h := newHarness(t)
			h.srv.cfg.Pusher.ResumeStoreMaxMessages = test.configured
			client, session := connectedSession(t, h, test.name)
			for range 5 {
				session.t.emit(context.Background(), func(uint32) []byte { return []byte("frame") })
			}
			session.t.mu.Lock()
			frames := session.t.store.len()
			session.t.mu.Unlock()
			if frames < test.minFrames || frames > test.maxFrames {
				t.Fatalf("resume store keeps %d frames, want %d..%d", frames, test.minFrames, test.maxFrames)
			}
			if err := client.conn.Close(websocket.StatusNormalClosure, ""); err != nil {
				t.Fatalf("close test transport: %v", err)
			}
		})
	}
}

func TestNewSessionUsesConfiguredResumeStoreByteLimit(t *testing.T) {
	maxInt := int(^uint(0) >> 1)
	for _, test := range []struct {
		name       string
		configured int64
		want       int
	}{
		{name: "zero is unlimited per session", configured: 0, want: maxInt},
		{name: "positive limit", configured: 4096, want: 4096},
		{name: "limit saturates at int range", configured: math.MaxInt64, want: maxInt},
	} {
		t.Run(test.name, func(t *testing.T) {
			h := newHarness(t)
			h.srv.cfg.Pusher.ResumeStoreMaxBytes = test.configured
			client, session := connectedSession(t, h, test.name)
			if got := session.t.store.maxBytes; got != test.want {
				t.Fatalf("resume store max bytes = %d, want %d", got, test.want)
			}
			if err := client.conn.Close(websocket.StatusNormalClosure, ""); err != nil {
				t.Fatalf("close test transport: %v", err)
			}
		})
	}
}
