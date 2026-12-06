package ws

import (
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/prometheus/client_golang/prometheus"
	dto "github.com/prometheus/client_model/go"

	"github.com/workadventure/workadventure/server-go/internal/auth"
	"github.com/workadventure/workadventure/server-go/internal/metrics"
	pb "github.com/workadventure/workadventure/server-go/internal/pb/messages"
)

func TestDeniedMoveKeepsPositionAppliesViewportAndStopBypassesLimiter(t *testing.T) {
	h := newHarness(t)
	alice := h.dial("alice", "", nil)
	alice.waitFor("room connected", func(message *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		return message.GetRoomConnectedMessage() != nil
	})
	alice.send(joinWithViewport(100, 100, 0, 0, 319, 319))
	alice.waitFor("room joined", func(message *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		return message.GetRoomJoinedMessage() != nil
	})

	bob := h.dial("bob", "", nil)
	bob.waitFor("room connected", func(message *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		return message.GetRoomConnectedMessage() != nil
	})
	bob.send(joinWithViewport(850, 850, 800, 800, 959, 959))
	bob.waitFor("room joined", func(message *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		return message.GetRoomJoinedMessage() != nil
	})

	session := sessionForUser(t, h, "alice")
	session.moveLimiter.tokens = 0
	session.moveLimiter.lastRefill = time.Now().Add(time.Hour)
	beforeDropped := wsCounterValue(t, metrics.DroppedMoves)
	beforeMoving := wsGaugeValue(t, metrics.MovingSockets)

	alice.send(userMoves(500, 500, true, 800, 800, 959, 959))
	alice.waitFor("denied move's viewport replay", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) bool {
		return sub.GetUserJoinedMessage().GetUserUuid() == "bob"
	})
	if got := locateUser(t, alice, "alice"); got.GetX() != 100 || got.GetY() != 100 {
		t.Fatalf("denied position changed in the room: %+v", got)
	}
	if got := wsCounterValue(t, metrics.DroppedMoves); got != beforeDropped+1 {
		t.Fatalf("dropped move counter = %v, want %v", got, beforeDropped+1)
	}
	if got := wsGaugeValue(t, metrics.MovingSockets); got != beforeMoving+1 {
		t.Fatalf("moving socket gauge = %v, want %v", got, beforeMoving+1)
	}

	alice.send(userMoves(500, 500, false, 800, 800, 959, 959))
	if got := locateUser(t, alice, "alice"); got.GetX() != 500 || got.GetY() != 500 {
		t.Fatalf("stopped move did not bypass the limiter: %+v", got)
	}
	if got := wsCounterValue(t, metrics.DroppedMoves); got != beforeDropped+1 {
		t.Fatalf("stopped move was counted as dropped: %v", got)
	}
	if got := wsGaugeValue(t, metrics.MovingSockets); got != beforeMoving {
		t.Fatalf("moving socket gauge after stop = %v, want %v", got, beforeMoving)
	}
}

func TestDestroyRemovesStillMovingSocketFromGauge(t *testing.T) {
	h := newHarness(t)
	h.dialAs(auth.Token{Identifier: "moving-user"}, "moving-connection")
	session := sessionForUser(t, h, "moving-user")
	before := wsGaugeValue(t, metrics.MovingSockets)
	session.trackMoving(true)
	if got := wsGaugeValue(t, metrics.MovingSockets); got != before+1 {
		t.Fatalf("moving gauge after start = %v, want %v", got, before+1)
	}

	session.destroy(websocket.StatusNormalClosure, "")
	if got := wsGaugeValue(t, metrics.MovingSockets); got != before {
		t.Fatalf("moving gauge after session destruction = %v, want %v", got, before)
	}
}

func joinWithViewport(x, y, left, top, right, bottom int32) *pb.ClientToServerMessage {
	return &pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_JoinRoomFrontMessage{JoinRoomFrontMessage: &pb.JoinRoomFrontMessage{
		Name: "player", AvailabilityStatus: pb.AvailabilityStatus_ONLINE,
		PositionMessage: &pb.PositionMessage{X: x, Y: y, Direction: pb.PositionMessage_DOWN},
		ViewportMessage: &pb.ViewportMessage{Left: left, Top: top, Right: right, Bottom: bottom},
	}}}
}

func userMoves(x, y int32, moving bool, left, top, right, bottom int32) *pb.ClientToServerMessage {
	return &pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_UserMovesMessage{UserMovesMessage: &pb.UserMovesMessage{
		Position: &pb.PositionMessage{X: x, Y: y, Direction: pb.PositionMessage_DOWN, Moving: moving},
		Viewport: &pb.ViewportMessage{Left: left, Top: top, Right: right, Bottom: bottom},
	}}}
}

func sessionForUser(t *testing.T, h *harness, uuid string) *Session {
	t.Helper()
	var found *Session
	h.srv.sessions.Range(func(key, _ any) bool {
		session := key.(*Session)
		if session.info.userUUID == uuid {
			found = session
			return false
		}
		return true
	})
	if found == nil {
		t.Fatalf("session for %q was not registered", uuid)
	}
	return found
}

func locateUser(t *testing.T, c *client, uuid string) *pb.PositionMessage {
	t.Helper()
	c.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_AskPositionMessage{AskPositionMessage: &pb.AskPositionMessage{
		UserIdentifier: uuid,
		AskType:        pb.AskPositionMessage_LOCATE,
	}}})
	return expect(c, time.Second, "locate-position response", func(message *pb.ServerToClientMessage, _ *pb.SubMessage) (*pb.PositionMessage, bool) {
		if message == nil {
			return nil, false
		}
		located := message.GetLocatePositionMessage()
		if located == nil || located.GetUserUuid() != uuid {
			return nil, false
		}
		return located.GetPosition(), true
	})
}

func wsGaugeValue(t *testing.T, gauge prometheus.Gauge) float64 {
	t.Helper()
	var metric dto.Metric
	if err := gauge.Write(&metric); err != nil {
		t.Fatal(err)
	}
	return metric.GetGauge().GetValue()
}

func wsCounterValue(t *testing.T, counter prometheus.Counter) float64 {
	t.Helper()
	var metric dto.Metric
	if err := counter.Write(&metric); err != nil {
		t.Fatal(err)
	}
	return metric.GetCounter().GetValue()
}
