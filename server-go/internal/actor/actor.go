// Package actor gives each piece of shared state (a room, a space) a single owner goroutine. Every change to that
// state is a closure run on the owner, one at a time, so the state needs no lock, and different rooms run in
// parallel on all cores.
package actor

import (
	"context"
	"errors"
	"log/slog"
	"runtime/debug"
	"strings"
	"sync"
	"time"

	"github.com/workadventure/workadventure/server-go/internal/metrics"
)

type Actor struct {
	name   string
	done   chan struct{}
	timers Timers
	// onPanic runs on the actor after a closure panicked: the state it left half-changed cannot be trusted.
	onPanic      func()
	mu           sync.Mutex
	stopped      bool
	queue        []queued
	posted       int
	capacity     int
	waiting      bool
	wake         chan struct{}
	space        chan struct{}
	spaceWaiters int
}

type queued struct {
	f      func()
	posted bool
}

var errStopped = errors.New("actor stopped")

// Timers schedules f after d; stop cancels it and says whether it did. A core.Clock is one: the real clock, or a
// fake one that tests advance by hand.
type Timers interface {
	AfterFunc(d time.Duration, f func()) (stop func() bool)
}

type realTimers struct{}

func (realTimers) AfterFunc(d time.Duration, f func()) func() bool { return time.AfterFunc(d, f).Stop }

// Start launches the owner goroutine. size bounds queued Post closures; zero waits for the actor to be ready to
// receive one. name starts with the kind of actor and a space ("room …"), the label of its panics. timers runs After;
// nil is the real clock. onPanic, when not nil, runs after a closure panicked.
func Start(name string, size int, timers Timers, onPanic func()) *Actor {
	if size < 0 {
		panic("actor: negative queue size")
	}
	if timers == nil {
		timers = realTimers{}
	}
	a := &Actor{name: name, done: make(chan struct{}), timers: timers, onPanic: onPanic, capacity: size,
		wake: make(chan struct{}, 1), space: make(chan struct{})}
	go a.run()
	return a
}

func (a *Actor) run() {
	defer close(a.done)
	for {
		a.mu.Lock()
		if len(a.queue) == 0 {
			if a.stopped {
				a.mu.Unlock()
				return
			}
			a.waiting = true
			a.notifySpaceLocked()
			a.mu.Unlock()
			<-a.wake
			continue
		}
		task := a.queue[0]
		a.queue[0] = queued{}
		a.queue = a.queue[1:]
		if task.posted {
			a.posted--
			a.notifySpaceLocked()
		}
		a.mu.Unlock()
		a.safely(task.f)
	}
}

func (a *Actor) notifySpaceLocked() {
	if a.spaceWaiters == 0 {
		return
	}
	close(a.space)
	a.space = make(chan struct{})
	a.spaceWaiters = 0
}

func (a *Actor) notify() {
	select {
	case a.wake <- struct{}{}:
	default:
	}
}

func (a *Actor) canPostLocked() bool {
	if a.capacity == 0 {
		return a.waiting
	}
	return a.posted < a.capacity
}

func (a *Actor) enqueueLocked(f func(), posted bool) {
	a.queue = append(a.queue, queued{f: f, posted: posted})
	if posted {
		a.posted++
	}
	a.waiting = false
}

// safely keeps one faulty message from killing the whole process (and every other room with it), like the
// per-message catch of the TS services. Unlike a TS handler, which mostly throws while validating, before any
// change, a Go panic is a bug that may stop half-way through a change: onPanic then deals with the state left.
func (a *Actor) safely(f func()) {
	if a.recovered(f) && a.onPanic != nil {
		a.recovered(a.onPanic) // a panic of its own is logged and counted, not handled again
	}
}

// recovered runs f and says whether it panicked; the panic is logged, so sent to Sentry, and counted.
func (a *Actor) recovered(f func()) (panicked bool) {
	defer func() {
		if r := recover(); r != nil {
			panicked = true
			slog.Error("panic in actor", "actor", a.name, "panic", r, "stack", string(debug.Stack()))
			kind, _, _ := strings.Cut(a.name, " ")
			metrics.ActorPanics.WithLabelValues(kind).Inc()
		}
	}()
	f()
	return false
}

// Post queues f, blocking while the queue has size normal closures. A connection reader that blocks here stops
// reading its socket, which pushes back on that client through TCP instead of buffering without bound.
func (a *Actor) Post(ctx context.Context, f func()) error {
	for {
		a.mu.Lock()
		if a.stopped {
			a.mu.Unlock()
			return errStopped
		}
		if a.canPostLocked() {
			a.enqueueLocked(f, true)
			a.mu.Unlock()
			a.notify()
			return nil
		}
		a.spaceWaiters++
		space := a.space
		a.mu.Unlock()
		select {
		case <-space:
		case <-ctx.Done():
			a.mu.Lock()
			if space == a.space && a.spaceWaiters > 0 {
				a.spaceWaiters--
			}
			a.mu.Unlock()
			return ctx.Err()
		}
	}
}

// TryPost queues f only if there is room. For senders that must never block, such as another actor.
func (a *Actor) TryPost(f func()) bool {
	a.mu.Lock()
	if a.stopped || !a.canPostLocked() {
		a.mu.Unlock()
		return false
	}
	a.enqueueLocked(f, true)
	a.mu.Unlock()
	a.notify()
	return true
}

// Later queues f in order without waiting for the normal queue capacity, unless the actor stopped: then f is dropped.
func (a *Actor) Later(f func()) {
	a.mu.Lock()
	if a.stopped {
		a.mu.Unlock()
		return
	}
	a.enqueueLocked(f, false)
	a.mu.Unlock()
	a.notify()
}

// After runs f on the actor once d has passed, unless the actor stopped by then. stop cancels it; f may still run
// if it was already queued, so f checks that it is still wanted.
func (a *Actor) After(d time.Duration, f func()) (stop func()) {
	s := a.timers.AfterFunc(d, func() { a.Later(f) })
	return func() { s() }
}

// Stop ends the actor once the closures already queued have run. Whoever owns the actor guarantees that nothing
// is posted after Stop (see registry.Refs), except through Later and After, which drop what comes too late.
func (a *Actor) Stop() {
	a.mu.Lock()
	if !a.stopped {
		a.stopped = true
		a.waiting = false
		a.notifySpaceLocked()
	}
	a.mu.Unlock()
	a.notify()
}

// Done is closed when the actor has stopped.
func (a *Actor) Done() <-chan struct{} { return a.done }
