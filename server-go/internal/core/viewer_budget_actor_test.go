package core

import (
	"math"
	"reflect"
	"testing"
	"time"
)

func newViewerTestRoom(t *testing.T, viewers ViewerConfig) (*Room, *fakeClock) {
	t.Helper()
	clock := newFakeClock()
	viewers.StaggerDelay = func(time.Duration) time.Duration { return 0 }
	r := NewRoom("viewer-room", Config{
		MinimumDistance: 64,
		GroupRadius:     48,
		MaxPerGroup:     4,
		Viewers:         viewers,
		Clock:           clock,
	})
	t.Cleanup(r.Stop)
	return r, clock
}

func joinViewerTestPeer(t *testing.T, r *Room, name string, position Position, viewport Viewport) *recorder {
	t.Helper()
	peer := &recorder{}
	if err := r.Join(ctx, peer, JoinRequest{UUID: name, TabID: name, Name: name, Position: position, Viewport: viewport, Status: StatusOnline}); err != nil {
		t.Fatal(err)
	}
	return peer
}

func TestViewerBudgetOptInDefersZoneJoinsUntilInitialRank(t *testing.T) {
	viewport := Viewport{Left: 0, Top: 0, Right: 319, Bottom: 319}
	disabled, _ := newViewerTestRoom(t, ViewerConfig{})
	disabledAlice := joinViewerTestPeer(t, disabled, "alice", Position{X: 100, Y: 100}, viewport)
	joinViewerTestPeer(t, disabled, "bob", Position{X: 200, Y: 100}, viewport)
	sync_(t, disabled)
	if !has(disabledAlice.take(), func(joined UserJoined) bool { return joined.User.Name == "bob" }) {
		t.Fatal("disabled viewer budget changed direct zone delivery")
	}

	enabled, clock := newViewerTestRoom(t, ViewerConfig{Enabled: true, FullRatePeers: 1, MaxPeers: 1})
	alice := joinViewerTestPeer(t, enabled, "alice", Position{X: 100, Y: 100}, viewport)
	bob := joinViewerTestPeer(t, enabled, "bob", Position{X: 200, Y: 100}, viewport)
	sync_(t, enabled)
	if has(alice.take(), any_[UserJoined]) || has(bob.take(), any_[UserJoined]) {
		t.Fatal("budget-managed zone joins were sent before the initial rank tick")
	}

	clock.Advance(0)
	sync_(t, enabled)
	if !has(alice.take(), func(joined UserJoined) bool { return joined.User.Name == "bob" }) ||
		!has(bob.take(), func(joined UserJoined) bool { return joined.User.Name == "alice" }) {
		t.Fatal("initial zero-delay rank did not admit the visible peers")
	}
	if clock.Next() {
		t.Fatal("fully full-rate peers left a redundant rank timer")
	}
}

func TestViewerBudgetUsesViewportCenterUntilOriginIsSet(t *testing.T) {
	r, clock := newViewerTestRoom(t, ViewerConfig{Enabled: true, FullRatePeers: 1, MaxPeers: 1})
	viewport := Viewport{Left: 0, Top: 0, Right: 319, Bottom: 319}
	viewer := joinViewerTestPeer(t, r, "viewer", Position{X: 100, Y: 100, Moving: true}, viewport)
	joinViewerTestPeer(t, r, "near-view-center", Position{X: 160, Y: 150, Moving: true}, viewport)
	joinViewerTestPeer(t, r, "near-player", Position{X: 110, Y: 100, Moving: true}, viewport)
	sync_(t, r)
	viewer.take()

	clock.Advance(0)
	sync_(t, r)
	var joined []string
	for _, event := range viewer.take() {
		if message, ok := event.(UserJoined); ok {
			joined = append(joined, message.User.Name)
		}
	}
	if !reflect.DeepEqual(joined, []string{"near-view-center"}) {
		t.Fatalf("fallback origin selected %v, want the peer nearest the viewport center", joined)
	}
}

func TestViewerBudgetSendsFullRateMovesAndConflatesReducedRateMoves(t *testing.T) {
	r, clock := newViewerTestRoom(t, ViewerConfig{Enabled: true, FullRatePeers: 1, MaxPeers: 2})
	viewport := Viewport{Left: 0, Top: 0, Right: 319, Bottom: 319}
	viewer := joinViewerTestPeer(t, r, "viewer", Position{X: 100, Y: 100, Moving: true}, viewport)
	fast := joinViewerTestPeer(t, r, "fast", Position{X: 120, Y: 100, Moving: true}, viewport)
	slow := joinViewerTestPeer(t, r, "slow", Position{X: 220, Y: 100, Moving: true}, viewport)
	sync_(t, r)
	viewer.take()

	clock.Advance(0)
	sync_(t, r)
	initial := viewer.take()
	fastID := userIDFromEvents(t, fast.take())
	slowID := userIDFromEvents(t, slow.take())
	joinIndex, moveIndex := -1, -1
	for i, event := range initial {
		switch message := event.(type) {
		case UserJoined:
			if message.User.ID == slowID {
				joinIndex = i
			}
		case UserMoved:
			if message.UserID == slowID {
				moveIndex = i
			}
		}
	}
	if joinIndex < 0 || moveIndex <= joinIndex {
		t.Fatalf("reduced-rate admission must send join then move: %#v", initial)
	}
	if has(initial, func(message UserJoined) bool { return message.User.ID == fastID }) == false {
		t.Fatal("full-rate candidate was not admitted")
	}

	if err := r.Move(ctx, fast, Position{X: 130, Y: 100, Moving: true}, nil); err != nil {
		t.Fatal(err)
	}
	sync_(t, r)
	if !has(viewer.take(), func(message UserMoved) bool { return message.UserID == fastID && message.Position.X == 130 }) {
		t.Fatal("full-rate movement was not sent immediately")
	}

	if err := r.Move(ctx, slow, Position{X: 230, Y: 100, Moving: true}, nil); err != nil {
		t.Fatal(err)
	}
	if err := r.Move(ctx, slow, Position{X: 240, Y: 100, Moving: true}, nil); err != nil {
		t.Fatal(err)
	}
	sync_(t, r)
	if has(viewer.take(), func(message UserMoved) bool { return message.UserID == slowID }) {
		t.Fatal("reduced-rate movement was sent before a conflated tick")
	}
	clock.Advance(time.Second)
	sync_(t, r)
	if !has(viewer.take(), func(message UserMoved) bool { return message.UserID == slowID && message.Position.X == 240 }) {
		t.Fatal("conflated tick did not send the latest reduced-rate position")
	}

	if err := r.Move(ctx, slow, Position{X: 240, Y: 100, Moving: false}, nil); err != nil {
		t.Fatal(err)
	}
	sync_(t, r)
	if !has(viewer.take(), func(message UserMoved) bool { return message.UserID == slowID && !message.Position.Moving }) {
		t.Fatal("stop was not sent immediately for a known peer")
	}
	clock.Advance(time.Second)
	sync_(t, r)
	if has(viewer.take(), func(message UserMoved) bool { return message.UserID == slowID }) {
		t.Fatal("conflated tick resent the already-delivered stop")
	}

	if err := r.Leave(ctx, slow); err != nil {
		t.Fatal(err)
	}
	sync_(t, r)
	if events := viewer.take(); len(events) != 1 || !has(events, func(message UserLeft) bool { return message.UserID == slowID }) {
		t.Fatalf("leave was not sent exactly once: %#v", events)
	}
	clock.Advance(viewerRerankInterval)
	sync_(t, r)
	if clock.Next() {
		t.Fatal("rank timer remained after all visible peers fit full-rate capacity")
	}
}

func TestViewerBudgetKeepsReducedRateCadenceUnderRecurringDepartures(t *testing.T) {
	r, clock := newViewerTestRoom(t, ViewerConfig{Enabled: true, FullRatePeers: 1, MaxPeers: 2})
	viewport := Viewport{Left: 0, Top: 0, Right: 319, Bottom: 319}
	viewer := joinViewerTestPeer(t, r, "viewer", Position{X: 100, Y: 100, Moving: true}, viewport)
	joinViewerTestPeer(t, r, "fast", Position{X: 120, Y: 100, Moving: true}, viewport)
	slow := joinViewerTestPeer(t, r, "slow", Position{X: 220, Y: 100, Moving: true}, viewport)
	sync_(t, r)
	slowID := userIDFromEvents(t, slow.take())
	clock.Advance(0)
	sync_(t, r)
	viewer.take()

	churn := joinViewerTestPeer(t, r, "churn-0", Position{X: 300, Y: 100}, viewport)
	if err := r.Move(ctx, slow, Position{X: 230, Y: 100, Moving: true}, nil); err != nil {
		t.Fatal(err)
	}
	sync_(t, r)
	viewer.take()

	const step = 100 * time.Millisecond
	delivered := map[int32]time.Duration{}
	for elapsed := step; elapsed <= 2*time.Second; elapsed += step {
		clock.Advance(step)
		sync_(t, r)
		for _, event := range viewer.take() {
			if moved, ok := event.(UserMoved); ok && moved.UserID == slowID {
				if _, seen := delivered[moved.Position.X]; !seen {
					delivered[moved.Position.X] = elapsed
				}
			}
		}
		if elapsed%(400*time.Millisecond) == 0 {
			if err := r.Leave(ctx, churn); err != nil {
				t.Fatal(err)
			}
			churn = joinViewerTestPeer(t, r, "churn-"+elapsed.String(), Position{X: 300, Y: 100}, viewport)
		}
		if elapsed == time.Second {
			if err := r.Move(ctx, slow, Position{X: 250, Y: 100, Moving: true}, nil); err != nil {
				t.Fatal(err)
			}
		}
		sync_(t, r)
	}
	want := map[int32]time.Duration{230: 500 * time.Millisecond, 250: 1500 * time.Millisecond}
	if !reflect.DeepEqual(delivered, want) {
		t.Fatalf("reduced-rate moves delivered at %v, want the 1 Hz flushes %v despite a departure every 400ms", delivered, want)
	}
}

func TestViewerBudgetDoesNotMoveOrLeavePeersItNeverAdmitted(t *testing.T) {
	r, clock := newViewerTestRoom(t, ViewerConfig{Enabled: true, FullRatePeers: 1, MaxPeers: 1})
	viewport := Viewport{Left: 0, Top: 0, Right: 319, Bottom: 319}
	viewer := joinViewerTestPeer(t, r, "viewer", Position{X: 100, Y: 100, Moving: true}, viewport)
	farther := joinViewerTestPeer(t, r, "farther", Position{X: 105, Y: 100, Moving: true}, viewport)
	closer := joinViewerTestPeer(t, r, "closer", Position{X: 115, Y: 100, Moving: true}, viewport)
	sync_(t, r)
	viewer.take()
	fartherID := userIDFromEvents(t, farther.take())
	closerID := userIDFromEvents(t, closer.take())

	clock.Advance(0)
	sync_(t, r)
	admissions := viewer.take()
	if !has(admissions, func(message UserJoined) bool { return message.User.ID == closerID }) ||
		has(admissions, func(message UserJoined) bool { return message.User.ID == fartherID }) {
		t.Fatalf("nearest candidate admission = %#v", admissions)
	}

	if err := r.Move(ctx, farther, Position{X: 250, Y: 100, Moving: false}, nil); err != nil {
		t.Fatal(err)
	}
	sync_(t, r)
	if events := viewer.take(); has(events, func(message UserMoved) bool { return message.UserID == fartherID }) {
		t.Fatalf("viewer received a move for a peer it never joined: %#v", events)
	}
	if err := r.Leave(ctx, farther); err != nil {
		t.Fatal(err)
	}
	sync_(t, r)
	if events := viewer.take(); has(events, func(message UserLeft) bool { return message.UserID == fartherID }) {
		t.Fatalf("viewer received a leave for a peer it never joined: %#v", events)
	}
	clock.Advance(viewerRerankInterval)
	sync_(t, r)
	if clock.Next() {
		t.Fatal("budget kept a rank timer after only the admitted peer remained")
	}
}

func TestViewerOriginUpdatesBeforeViewportFastPath(t *testing.T) {
	r, _ := newViewerTestRoom(t, ViewerConfig{Enabled: true, FullRatePeers: 1, MaxPeers: 1})
	alice := joinViewerTestPeer(t, r, "alice", Position{X: 100, Y: 100}, Viewport{Left: 0, Top: 0, Right: 319, Bottom: 319})
	sync_(t, r)
	alice.take()

	origin := Position{X: 10, Y: 20}
	if err := r.SetViewerOrigin(ctx, alice, origin); err != nil {
		t.Fatal(err)
	}
	if err := r.SetViewport(ctx, alice, Viewport{Left: 1, Top: 1, Right: 319, Bottom: 319}); err != nil {
		t.Fatal(err)
	}
	sync_(t, r)
	state := viewerOriginState(t, r, alice)
	if !state.hasOrigin || state.origin != origin || state.viewportCenter != (Position{X: 160, Y: 160}) {
		t.Fatalf("origin/center after same-rectangle update = %+v", state)
	}

	moved := Position{X: 30, Y: 40, Moving: true}
	if err := r.Move(ctx, alice, moved, nil); err != nil {
		t.Fatal(err)
	}
	sync_(t, r)
	if state = viewerOriginState(t, r, alice); state.origin != moved {
		t.Fatalf("Room.Move did not refresh viewer origin: %+v", state)
	}
}

func TestViewerStaggerUsesTheGoldenPhaseAndCanBeDisabledInTests(t *testing.T) {
	viewerStaggerPhase.Lock()
	previous := viewerStaggerPhase.phase
	viewerStaggerPhase.phase = 0
	viewerStaggerPhase.Unlock()
	t.Cleanup(func() {
		viewerStaggerPhase.Lock()
		viewerStaggerPhase.phase = previous
		viewerStaggerPhase.Unlock()
	})
	if got, want := viewerStaggerDelay(ViewerConfig{}, 500*time.Millisecond), 309*time.Millisecond; got != want {
		t.Fatalf("first stagger offset = %v, want %v", got, want)
	}
	if got := viewerStaggerDelay(ViewerConfig{StaggerDelay: func(time.Duration) time.Duration { return 0 }}, 500*time.Millisecond); got != 0 {
		t.Fatalf("no-stagger policy returned %v", got)
	}
}

type viewerOriginSnapshot struct {
	origin         Position
	viewportCenter Position
	hasOrigin      bool
}

func viewerOriginState(t *testing.T, r *Room, peer Peer) viewerOriginSnapshot {
	t.Helper()
	state := make(chan viewerOriginSnapshot, 1)
	if err := r.a.Post(ctx, func() {
		viewer := r.s.byPeer[peer]
		state <- viewerOriginSnapshot{origin: viewer.budget.origin, viewportCenter: viewer.budget.viewportCenter, hasOrigin: viewer.budget.hasOrigin}
	}); err != nil {
		t.Fatal(err)
	}
	return <-state
}

func userIDFromEvents(t *testing.T, events []any) int32 {
	t.Helper()
	for _, event := range events {
		if joined, ok := event.(RoomJoined); ok {
			return joined.UserID
		}
	}
	t.Fatal("room join event is missing")
	return 0
}

func TestMidInt32MatchesInt64(t *testing.T) {
	vals := []int32{math.MinInt32, math.MinInt32 + 1, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, math.MaxInt32 - 1, math.MaxInt32}
	for _, a := range vals {
		for _, b := range vals {
			want := int32((int64(a) + int64(b)) / 2) //nolint:gosec // test reference checked against int64 midpoint
			if got := midInt32(a, b); got != want {
				t.Fatalf("midInt32(%d, %d) = %d, want %d", a, b, got, want)
			}
		}
	}
}
