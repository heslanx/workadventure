package actor

import (
	"context"
	"sync"
	"testing"
	"time"

	dto "github.com/prometheus/client_model/go"

	"github.com/workadventure/workadventure/server-go/internal/metrics"
)

func TestClosuresRunInOrderOnOneGoroutine(t *testing.T) {
	a := Start("t", 4, nil, nil)
	var got []int // touched only by the actor: the race detector checks there is no other writer
	for i := 0; i < 100; i++ {
		if err := a.Post(context.Background(), func() { got = append(got, i) }); err != nil {
			t.Fatal(err)
		}
	}
	a.Stop()
	<-a.Done()
	for i, v := range got {
		if v != i {
			t.Fatalf("out of order at %d: %v", i, got)
		}
	}
}

func TestPostBlocksWhenFullAndHonoursContext(t *testing.T) {
	a := Start("t", 1, nil, nil)
	release := make(chan struct{})
	_ = a.Post(context.Background(), func() { <-release }) // occupies the goroutine
	_ = a.Post(context.Background(), func() {})            // fills the inbox
	if a.TryPost(func() {}) {
		t.Fatal("TryPost must fail on a full inbox")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()
	if err := a.Post(ctx, func() {}); err == nil {
		t.Fatal("Post must give up when the context ends")
	}
	close(release)
	a.Stop()
	<-a.Done()
}

func TestZeroCapacityPostWaitsForTheActor(t *testing.T) {
	a := Start("t", 0, nil, nil)
	actorEntered, releaseActor := make(chan struct{}), make(chan struct{})
	released, stopped := false, false
	defer func() {
		if !released {
			close(releaseActor)
		}
		if !stopped {
			a.Stop()
		}
		<-a.Done()
	}()

	firstPosted := make(chan error, 1)
	go func() {
		firstPosted <- a.Post(context.Background(), func() {
			close(actorEntered)
			<-releaseActor
		})
	}()
	select {
	case <-actorEntered:
	case <-time.After(time.Second):
		t.Fatal("the first closure did not reach the actor")
	}
	if err := <-firstPosted; err != nil {
		t.Fatal(err)
	}

	secondRan, secondPosted := make(chan struct{}), make(chan error, 1)
	go func() { secondPosted <- a.Post(context.Background(), func() { close(secondRan) }) }()
	select {
	case err := <-secondPosted:
		t.Fatalf("the second Post returned while the actor was busy: %v", err)
	case <-time.After(20 * time.Millisecond):
	}
	close(releaseActor)
	released = true
	if err := <-secondPosted; err != nil {
		t.Fatal(err)
	}
	<-secondRan
	a.Stop()
	stopped = true
}

func TestLaterBreaksAFullCallQueueCycle(t *testing.T) {
	a := Start("t", 1, nil, nil)
	calls := make(chan func(), 1)
	workerDone := make(chan struct{})
	go func() {
		defer close(workerDone)
		for f := range calls {
			f()
		}
	}()
	releaseCall := make(chan struct{})
	released, completed := false, false
	defer func() {
		if !released {
			close(releaseCall)
		}
		if !completed {
			select {
			case <-calls:
			default:
			}
		}
		a.Stop()
		<-a.Done()
		close(calls)
		<-workerDone
	}()

	callStarted, laterReturned, laterRan := make(chan struct{}), make(chan struct{}), make(chan struct{})
	calls <- func() {
		close(callStarted)
		<-releaseCall
		a.Later(func() { close(laterRan) })
		close(laterReturned)
	}
	<-callStarted
	calls <- func() {}

	actorEntered := make(chan struct{})
	if err := a.Post(context.Background(), func() {
		close(actorEntered)
		calls <- func() {}
	}); err != nil {
		t.Fatal(err)
	}
	<-actorEntered
	if err := a.Post(context.Background(), func() {}); err != nil {
		t.Fatal(err)
	}

	close(releaseCall)
	released = true
	probe := make(chan struct{})
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if err := a.Post(ctx, func() { close(probe) }); err != nil {
		t.Fatalf("the actor and call worker deadlocked while posting a callback: %v", err)
	}
	for _, wait := range []struct {
		name string
		ch   <-chan struct{}
	}{{"Later return", laterReturned}, {"Later callback", laterRan}, {"subsequent work", probe}} {
		select {
		case <-wait.ch:
		case <-time.After(time.Second):
			t.Fatalf("%s did not finish", wait.name)
		}
	}
	completed = true
}

func TestLaterPreservesOrderWithNormalPosts(t *testing.T) {
	a := Start("t", 1, nil, nil)
	actorEntered, releaseActor := make(chan struct{}), make(chan struct{})
	released, stopped := false, false
	defer func() {
		if !released {
			close(releaseActor)
		}
		if !stopped {
			a.Stop()
		}
		<-a.Done()
	}()

	var got []string
	if err := a.Post(context.Background(), func() {
		close(actorEntered)
		<-releaseActor
		got = append(got, "running")
	}); err != nil {
		t.Fatal(err)
	}
	<-actorEntered
	if err := a.Post(context.Background(), func() { got = append(got, "before") }); err != nil {
		t.Fatal(err)
	}
	a.Later(func() { got = append(got, "later") })

	close(releaseActor)
	released = true
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if err := a.Post(ctx, func() { got = append(got, "after") }); err != nil {
		t.Fatal(err)
	}
	a.Stop()
	stopped = true
	<-a.Done()

	want := []string{"running", "before", "later", "after"}
	if len(got) != len(want) {
		t.Fatalf("got order %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("got order %v, want %v", got, want)
		}
	}
}

func TestPanicDoesNotKillTheActor(t *testing.T) {
	a := Start("t", 2, nil, nil)
	var wg sync.WaitGroup
	wg.Add(1)
	_ = a.Post(context.Background(), func() { panic("boom") })
	_ = a.Post(context.Background(), wg.Done)
	wg.Wait()
	a.Stop()
}

// manualTimers fires the last timer started when the test says so.
type manualTimers struct{ fire func() }

func (m *manualTimers) AfterFunc(_ time.Duration, f func()) func() bool {
	m.fire = f
	return func() bool { m.fire = nil; return true }
}

func TestAfterRunsOnTheActorAndNotOnceItStopped(t *testing.T) {
	timers := &manualTimers{}
	a := Start("t", 1, timers, nil)
	ran := make(chan struct{})
	a.After(time.Second, func() { close(ran) })
	timers.fire()
	<-ran
	stop := a.After(time.Second, func() { t.Error("stopped") })
	stop()
	if timers.fire != nil {
		t.Fatal("stop cancels the timer")
	}
	a.After(time.Second, func() { t.Error("ran after the actor stopped") })
	a.Stop()
	<-a.Done()
	timers.fire() // must neither run nor post on the closed inbox
}

func TestAPanicIsCountedAndHandedToOnPanicOnce(t *testing.T) {
	before := panics()
	handled := 0
	a := Start("test t", 4, nil, func() { handled++; panic("again") })
	_ = a.Post(context.Background(), func() { panic("boom") })
	a.Stop()
	<-a.Done()
	if handled != 1 {
		t.Fatalf("onPanic ran %d times, want once even though it panicked itself", handled)
	}
	if n := panics() - before; n != 2 {
		t.Fatalf("counted %v panics, want 2", n)
	}
}

func panics() float64 {
	var m dto.Metric
	_ = metrics.ActorPanics.WithLabelValues("test").Write(&m)
	return m.GetCounter().GetValue()
}
