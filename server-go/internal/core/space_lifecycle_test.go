package core

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"
)

type gatedLiveKit struct {
	started     chan struct{}
	release     chan struct{}
	startOnce   sync.Once
	releaseOnce sync.Once
}

func newGatedLiveKit() *gatedLiveKit {
	return &gatedLiveKit{started: make(chan struct{}), release: make(chan struct{})}
}

func (lk *gatedLiveKit) CreateRoom(context.Context, string) error {
	lk.startOnce.Do(func() { close(lk.started) })
	<-lk.release
	return nil
}

func (*gatedLiveKit) DeleteRoom(context.Context, string) error { return nil }
func (*gatedLiveKit) Token(room string, user SpaceUser) (string, error) {
	return room + "/" + user.ID, nil
}
func (*gatedLiveKit) URL() string { return "ws://livekit.test" }

func (lk *gatedLiveKit) releaseRoom() {
	lk.releaseOnce.Do(func() { close(lk.release) })
}

func TestLiveKitWaitsForRoomBeforeFinalizingWebRTC(t *testing.T) {
	lk := newGatedLiveKit()
	media := DefaultMedia(lk)
	media.BackToWebRTCAfter, media.FinalizeAfter, media.Clock = 80*time.Millisecond, 30*time.Millisecond, newFakeClock()
	sp := NewSpaceWithMedia(SpaceKey{"http://play.test", "room#1#0"}, media)
	t.Cleanup(sp.Stop)
	t.Cleanup(lk.releaseRoom)

	var first *recorder
	for _, id := range []string{"a", "b", "c", "d", "e"} {
		peer := enter(t, sp, id)
		if first == nil {
			first = peer
		}
	}
	syncSpace(t, sp)
	select {
	case <-lk.started:
	case <-time.After(time.Second):
		t.Fatal("LiveKit room creation did not start")
	}

	clockOf(sp).Advance(media.FinalizeAfter + time.Millisecond)
	syncSpace(t, sp)
	if has(first.take(), strategy(nil, "finalize WEBRTC")) {
		t.Fatal("WebRTC was finalized before the LiveKit room existed")
	}

	lk.releaseRoom()
	settle(t, sp)
	eventually(t, sp, first, "a LiveKit invitation", strategy(nil, "invitation"))
	clockOf(sp).Advance(media.FinalizeAfter)
	syncSpace(t, sp)
	if !has(first.take(), strategy(nil, "finalize WEBRTC")) {
		t.Fatal("the old strategy was not finalized after LiveKit became ready")
	}
}

func TestLiveKitReentryFinalizesTheOldClientBeforeReusingTheRoom(t *testing.T) {
	sp, lk := liveKitSpace(t, FilterAllUsers)
	var first *recorder
	for _, id := range []string{"a", "b", "c", "d", "e"} {
		peer := enter(t, sp, id)
		if first == nil {
			first = peer
		}
	}
	eventually(t, sp, first, "a LiveKit invitation", strategy(nil, "invitation"))
	first.take()

	_ = sp.Leave(ctx, "e", nil)
	syncSpace(t, sp)
	clockOf(sp).Advance(80 * time.Millisecond)
	syncSpaceLater(t, sp)
	if !has(first.take(), strategy(nil, "switch WEBRTC")) {
		t.Fatal("the bubble did not switch back to WebRTC")
	}

	enter(t, sp, "f")
	settle(t, sp)
	events := first.take()
	finalizeIndex := spaceEventIndex(events, func(event SpacePrivateEvent) bool {
		finalize, ok := event.Event.(FinalizeSwitch)
		return ok && finalize.Strategy == strategyLiveKit
	})
	switchIndex := spaceEventIndex(events, func(event SpacePrivateEvent) bool {
		switchEvent, ok := event.Event.(SwitchStrategy)
		return ok && switchEvent.Strategy == strategyLiveKit
	})
	invitationIndex := spaceEventIndex(events, func(event SpacePrivateEvent) bool {
		_, ok := event.Event.(LiveKitInvitation)
		return ok
	})
	if finalizeIndex < 0 || switchIndex <= finalizeIndex || invitationIndex <= switchIndex {
		t.Fatalf("the old LiveKit state must finalize before a new switch and invitation: %#v", events)
	}
	created, deleted := lk.rooms()
	if len(created) != 1 || len(deleted) != 0 {
		t.Fatalf("re-entering the LiveKit grace period must reuse its room: created %v, deleted %v", created, deleted)
	}
}

func spaceEventIndex(events []any, match func(SpacePrivateEvent) bool) int {
	for i, event := range events {
		if private, ok := event.(SpacePrivateEvent); ok && match(private) {
			return i
		}
	}
	return -1
}

func syncSpaceLater(t *testing.T, sp *Space) {
	t.Helper()
	done := make(chan struct{})
	sp.a.Later(func() { close(done) })
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("the space did not process its queued callbacks")
	}
}

type lifecycleEgress struct {
	mu           sync.Mutex
	statuses     map[string]string
	startStatus  string
	startEntered chan struct{}
	startRelease <-chan struct{}
	failStops    int
	ended        chan RecordingEnded
	stopped      chan string
}

func (e *lifecycleEgress) Start(_ context.Context, _ string, recorder SpaceUser) (string, error) {
	if e.startEntered != nil {
		close(e.startEntered)
		<-e.startRelease
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	id := "EG_" + recorder.ID
	status := e.startStatus
	if status == "" {
		status = "EGRESS_ACTIVE"
	}
	e.statuses[id] = status
	return id, nil
}

func (e *lifecycleEgress) Stop(_ context.Context, id string) error {
	e.mu.Lock()
	if e.failStops > 0 {
		e.failStops--
		e.mu.Unlock()
		e.stopped <- id
		return errors.New("temporary stop failure")
	}
	e.statuses[id] = "EGRESS_COMPLETE"
	e.mu.Unlock()
	e.stopped <- id
	return nil
}

func (e *lifecycleEgress) Status(_ context.Context, id string) (EgressInfo, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	return EgressInfo{Status: e.statuses[id]}, nil
}

func (e *lifecycleEgress) RecordingEnded(ended RecordingEnded) {
	e.ended <- ended
}

func newLifecycleRecordingSpace() (*Space, *lifecycleEgress) {
	lk := &fakeLiveKit{}
	egress := &lifecycleEgress{
		statuses: map[string]string{},
		ended:    make(chan RecordingEnded, 2),
		stopped:  make(chan string, 2),
	}
	media := DefaultMedia(lk)
	media.Provider = ServerLiveKit{LiveKit: lk, Egress: egress}
	media.Recordings = egress
	media.FinalizeAfter, media.Clock = 20*time.Millisecond, newFakeClock()
	return NewSpaceWithMedia(SpaceKey{"http://play.test", "room#1#0"}, media), egress
}

func TestStartRecordingFailsWhenEgressFailsBeforeActive(t *testing.T) {
	sp, egress := newLifecycleRecordingSpace()
	t.Cleanup(sp.Stop)
	egress.startStatus = "EGRESS_FAILED"
	enter(t, sp, "host")

	if err := ask(t, sp, "host", StartRecording{}); err == nil {
		t.Fatal("StartRecording succeeded although the egress failed before becoming active")
	}
	select {
	case ended := <-egress.ended:
		if ended.Info.Status != "EGRESS_FAILED" {
			t.Fatalf("the admin was told the wrong terminal status: %+v", ended.Info)
		}
	case <-time.After(time.Second):
		t.Fatal("the failed egress was not reported")
	}
}

func TestRecordingEndedSurvivesSpaceActorStop(t *testing.T) {
	sp, egress := newLifecycleRecordingSpace()
	stopped := false
	t.Cleanup(func() {
		if !stopped {
			sp.Stop()
		}
	})

	enter(t, sp, "host")
	if err := ask(t, sp, "host", StartRecording{}); err != nil {
		t.Fatal(err)
	}
	egress.mu.Lock()
	egress.failStops = 1
	egress.mu.Unlock()
	_ = sp.Leave(ctx, "host", nil)
	settle(t, sp)
	select {
	case id := <-egress.stopped:
		if id != "EG_host" {
			t.Fatalf("the recorder's egress was not stopped: %q", id)
		}
	default:
		t.Fatal("the recorder's egress was not stopped before the space was released")
	}
	egress.mu.Lock()
	status := egress.statuses["EG_host"]
	egress.mu.Unlock()
	if status != "EGRESS_ACTIVE" {
		t.Fatalf("the first stop should fail and leave the egress active, got %q", status)
	}
	sp.Stop()
	stopped = true
	<-sp.Done()

	select {
	case ended := <-egress.ended:
		if ended.Info.Status != "EGRESS_COMPLETE" {
			t.Fatalf("the admin was told the wrong terminal status: %+v", ended.Info)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("RecordingEnded was dropped after the space actor stopped")
	}
	select {
	case id := <-egress.stopped:
		if id != "EG_host" {
			t.Fatalf("the egress retry targeted the wrong recorder: %q", id)
		}
	case <-time.After(time.Second):
		t.Fatal("the shutdown handoff did not retry the failed stop")
	}
}

func TestRecordingStartInFlightSurvivesSpaceActorStop(t *testing.T) {
	sp, egress := newLifecycleRecordingSpace()
	egress.startEntered = make(chan struct{})
	releaseStart := make(chan struct{})
	egress.startRelease = releaseStart
	started, stopped := false, false
	t.Cleanup(func() {
		if !started {
			close(releaseStart)
		}
		if !stopped {
			sp.Stop()
		}
	})

	enter(t, sp, "host")
	startReply := make(chan error, 1)
	if err := sp.Query(ctx, "host", StartRecording{}, false, func(err error) { startReply <- err }); err != nil {
		t.Fatal(err)
	}
	select {
	case <-egress.startEntered:
	case <-time.After(time.Second):
		t.Fatal("the egress start did not begin")
	}

	sp.Stop()
	stopped = true
	close(releaseStart)
	started = true
	<-sp.Done()
	select {
	case err := <-startReply:
		if err == nil {
			t.Fatal("the pending recording start succeeded after the space stopped")
		}
	case <-time.After(time.Second):
		t.Fatal("the pending recording start was not answered")
	}
	select {
	case ended := <-egress.ended:
		if ended.Info.Status != "EGRESS_COMPLETE" {
			t.Fatalf("the admin was told the wrong terminal status: %+v", ended.Info)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("the pending egress was not stopped and reported")
	}
	select {
	case id := <-egress.stopped:
		if id != "EG_host" {
			t.Fatalf("the pending recorder's egress was not stopped: %q", id)
		}
	case <-time.After(time.Second):
		t.Fatal("the pending recorder's egress was not stopped")
	}
}
