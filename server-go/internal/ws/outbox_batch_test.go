package ws

import (
	"testing"
	"time"

	"github.com/workadventure/workadventure/server-go/internal/core"
)

func TestBatchWindowKeepsTheFirstDeadlineForOrdinaryMessages(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	window := newBatchWindow(100*time.Millisecond, 0)
	var pending moveQueue

	deadline, reset, _ := window.push(&pending, core.NewMsg(core.UserMoved{UserID: 1, Position: core.Position{Moving: true}}, true), now)
	if !reset || !deadline.Equal(now.Add(100*time.Millisecond)) {
		t.Fatalf("first message deadline = %v, reset %v", deadline, reset)
	}
	later, reset, _ := window.push(&pending, core.NewMsg(core.UserMoved{UserID: 2, Position: core.Position{Moving: true}}, true), now.Add(40*time.Millisecond))
	if reset || !later.Equal(deadline) {
		t.Fatalf("ordinary message changed deadline to %v, reset %v; want %v and no reset", later, reset, deadline)
	}
}

func TestBatchWindowOpeningDeadlineDependsOnTheLastFlush(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	for _, test := range []struct {
		name       string
		earlyFlush time.Duration
		sinceFlush time.Duration // 0: no flush yet
		event      core.Event
		want       time.Duration
	}{
		{name: "first batch is idle", earlyFlush: 10 * time.Millisecond, event: core.UserMoved{UserID: 1, Position: core.Position{Moving: true}}, want: 10 * time.Millisecond},
		{name: "idle at exactly one interval", earlyFlush: 10 * time.Millisecond, sinceFlush: 100 * time.Millisecond, event: core.UserMoved{UserID: 1, Position: core.Position{Moving: true}}, want: 10 * time.Millisecond},
		{name: "busy just under one interval", earlyFlush: 10 * time.Millisecond, sinceFlush: 99 * time.Millisecond, event: core.UserMoved{UserID: 1, Position: core.Position{Moving: true}}, want: 100 * time.Millisecond},
		{name: "busy urgent opener keeps the full interval", earlyFlush: 10 * time.Millisecond, sinceFlush: 99 * time.Millisecond, event: core.UserLeft{UserID: 1}, want: 100 * time.Millisecond},
		{name: "early flush disabled stays on the interval", sinceFlush: time.Second, event: core.UserLeft{UserID: 1}, want: 100 * time.Millisecond},
	} {
		t.Run(test.name, func(t *testing.T) {
			window := newBatchWindow(100*time.Millisecond, test.earlyFlush)
			if test.sinceFlush > 0 {
				window.flushed(now.Add(-test.sinceFlush), true)
			}
			var pending moveQueue
			deadline, reset, _ := window.push(&pending, core.NewMsg(test.event, true), now)
			if !reset || !deadline.Equal(now.Add(test.want)) {
				t.Fatalf("opening deadline = %v (reset %v), want now+%v", deadline.Sub(now), reset, test.want)
			}
		})
	}
}

func TestBatchWindowUrgentMessageShortensAnOpenBusyBatch(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	window := newBatchWindow(100*time.Millisecond, 10*time.Millisecond)
	window.flushed(now.Add(-60*time.Millisecond), true)
	var pending moveQueue

	opened, _, _ := window.push(&pending, core.NewMsg(core.UserMoved{UserID: 1, Position: core.Position{Moving: true}}, true), now)
	if !opened.Equal(now.Add(100 * time.Millisecond)) {
		t.Fatalf("busy opener deadline = now+%v, want now+100ms", opened.Sub(now))
	}
	deadline, reset, _ := window.push(&pending, core.NewMsg(core.UserLeft{UserID: 2}, true), now.Add(20*time.Millisecond))
	if want := now.Add(30 * time.Millisecond); !reset || !deadline.Equal(want) {
		t.Fatalf("urgent deadline = now+%v (reset %v), want now+30ms", deadline.Sub(now), reset)
	}
}

func TestBatchWindowUrgentStopUsesCeilingHalfIntervalSpacing(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	window := newBatchWindow(101*time.Millisecond, 10*time.Millisecond)
	window.lastFlushAt = now
	var pending moveQueue

	window.push(&pending, core.NewMsg(core.UserMoved{UserID: 1, Position: core.Position{Moving: true}}, true), now)
	deadline, reset, coalesced := window.push(&pending, core.NewMsg(core.UserMoved{UserID: 1, Position: core.Position{Moving: false}}, true), now.Add(20*time.Millisecond))
	if !reset || !coalesced {
		t.Fatalf("urgent stop reset = %v, position coalesced = %v; want both", reset, coalesced)
	}
	if want := now.Add(51 * time.Millisecond); !deadline.Equal(want) {
		t.Fatalf("urgent stop deadline = %v, want %v", deadline, want)
	}
}

func TestBatchWindowUrgentEventsAndNonUrgentGroupEvents(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	for _, test := range []struct {
		name   string
		event  core.Event
		urgent bool
	}{
		{name: "stop", event: core.UserMoved{UserID: 1, Position: core.Position{Moving: false}}, urgent: true},
		{name: "leave", event: core.UserLeft{UserID: 1}, urgent: true},
		{name: "group delete", event: core.GroupDeleted{GroupID: 1}},
		{name: "group users update", event: core.GroupUsersUpdated{GroupID: 1}},
	} {
		t.Run(test.name, func(t *testing.T) {
			window := newBatchWindow(100*time.Millisecond, 10*time.Millisecond)
			window.flushed(now.Add(-50*time.Millisecond), true) // busy: the batch opens on the full interval
			var pending moveQueue
			first, _, _ := window.push(&pending, core.NewMsg(core.UserMoved{UserID: 2, Position: core.Position{Moving: true}}, true), now)
			got, reset, _ := window.push(&pending, core.NewMsg(test.event, true), now.Add(20*time.Millisecond))
			if reset != test.urgent {
				t.Fatalf("reset = %v, want %v", reset, test.urgent)
			}
			if test.urgent {
				if !got.Before(first) {
					t.Fatalf("urgent deadline %v is not before %v", got, first)
				}
			} else if !got.Equal(first) {
				t.Fatalf("non-urgent group event changed deadline to %v, want %v", got, first)
			}
		})
	}
}

func TestBatchWindowClampsEarlyFlushAndDefaultsTheInterval(t *testing.T) {
	defaulted := newBatchWindow(0, -time.Millisecond)
	if defaulted.interval != batchDelay || defaulted.earlyFlush != 0 {
		t.Fatalf("zero interval config = %v interval, %v early flush", defaulted.interval, defaulted.earlyFlush)
	}
	clamped := newBatchWindow(20*time.Millisecond, time.Second)
	if clamped.interval != 20*time.Millisecond || clamped.earlyFlush != 20*time.Millisecond {
		t.Fatalf("clamped config = %v interval, %v early flush", clamped.interval, clamped.earlyFlush)
	}
}

func TestBatchWindowCoalescesGroupUpdatesAtTheirOriginalPosition(t *testing.T) {
	var pending moveQueue
	window := newBatchWindow(100*time.Millisecond, 0)
	now := time.Unix(1_700_000_000, 0)
	window.push(&pending, core.NewMsg(core.GroupUpdated{GroupID: 1, X: 10}, true), now)
	window.push(&pending, core.NewMsg(core.UserLeft{UserID: 9}, true), now)
	window.push(&pending, core.NewMsg(core.GroupUpdated{GroupID: 2, X: 20}, true), now)
	window.push(&pending, core.NewMsg(core.GroupUpdated{GroupID: 1, X: 30}, true), now)

	if len(pending.items) != 3 {
		t.Fatalf("batch has %d messages, want 3", len(pending.items))
	}
	first := pending.items[0].Event.(core.GroupUpdated)
	if first.GroupID != 1 || first.X != 30 {
		t.Fatalf("first group update = %+v, want latest group 1 update in its original slot", first)
	}
	if _, ok := pending.items[1].Event.(core.UserLeft); !ok {
		t.Fatalf("middle message = %T, want UserLeft", pending.items[1].Event)
	}
	last := pending.items[2].Event.(core.GroupUpdated)
	if last.GroupID != 2 || last.X != 20 {
		t.Fatalf("last group update = %+v, want group 2", last)
	}
}

func TestBatchWindowGroupEventsInvalidateCoalescingAndFlushClearsIndexes(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	for _, test := range []struct {
		name    string
		barrier core.Event
	}{
		{name: "delete", barrier: core.GroupDeleted{GroupID: 1}},
		{name: "users update", barrier: core.GroupUsersUpdated{GroupID: 1}},
	} {
		t.Run(test.name, func(t *testing.T) {
			var pending moveQueue
			window := newBatchWindow(100*time.Millisecond, 0)
			window.push(&pending, core.NewMsg(core.GroupUpdated{GroupID: 1, X: 10}, true), now)
			window.push(&pending, core.NewMsg(test.barrier, true), now)
			window.push(&pending, core.NewMsg(core.GroupUpdated{GroupID: 1, X: 30}, true), now)
			if len(pending.items) != 3 {
				t.Fatalf("group update crossed %T barrier: got %d messages, want 3", test.barrier, len(pending.items))
			}
			window.flushed(now.Add(time.Second), true)
			pending.reset()
			window.push(&pending, core.NewMsg(core.GroupUpdated{GroupID: 1, X: 40}, true), now.Add(2*time.Second))
			if len(pending.items) != 1 {
				t.Fatalf("new batch retained old group index: got %d messages, want 1", len(pending.items))
			}
		})
	}
}

func TestBatchWindowRecordsOnlyNonEmptyFlushesWhenEarlyFlushIsEnabled(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	window := newBatchWindow(100*time.Millisecond, 10*time.Millisecond)
	window.flushed(now.Add(time.Second), false)
	if !window.lastFlushAt.IsZero() {
		t.Fatalf("empty flush set lastFlushAt to %v", window.lastFlushAt)
	}
	window.flushed(now.Add(2*time.Second), true)
	if want := now.Add(2 * time.Second); !window.lastFlushAt.Equal(want) {
		t.Fatalf("non-empty flush time = %v, want %v", window.lastFlushAt, want)
	}
}
