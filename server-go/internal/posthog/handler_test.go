package posthog

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/workadventure/workadventure/server-go/internal/sentryx"
)

func TestLogHandlerCapturesOnlyRawErrorAndPanicAttributes(t *testing.T) {
	capturer, requests := newTestCapturer(t, "", nil)
	logger := slog.New(capturer.Handler(slog.DiscardHandler))
	logger.Error("plain error without an exception attribute")
	logger.Error("request failed", "error", &testError{message: "original error"})
	logger.Error("panic log", "error", errors.New("secondary"), "panic", "original panic", "stack", `goroutine 1 [running]:
example.com/acme/internal/actor.(*Actor).run()
	/Users/private/workadventure/actor.go:42 +0x12
runtime.goexit()
	/usr/local/go/src/runtime/asm_arm64.s:1222 +0x1
`)
	closeCapturer(t, capturer)

	request := <-requests
	batch := request.body["batch"].([]any)
	if len(batch) != 2 {
		t.Fatalf("captured %d log events, want 2", len(batch))
	}
	first := batch[0].(map[string]any)["properties"].(map[string]any)["$exception_list"].([]any)[0].(map[string]any)
	if first["value"] != "original error" || first["mechanism"].(map[string]any)["handled"] != true {
		t.Fatalf("error attribute was not captured unchanged: %#v", first)
	}
	second := batch[1].(map[string]any)["properties"].(map[string]any)["$exception_list"].([]any)[0].(map[string]any)
	if second["value"] != "original panic" || second["mechanism"].(map[string]any)["handled"] != false {
		t.Fatalf("panic attribute was not preferred or preserved: %#v", second)
	}
	frames := second["stacktrace"].(map[string]any)["frames"].([]any)
	if len(frames) < 1 {
		t.Fatalf("original panic stack was not captured: %#v", second["stacktrace"])
	}
	frame := frames[0].(map[string]any)
	if frame["filename"] != "actor.go" || frame["module"] != "actor" || frame["function"] != "(*Actor).run" || frame["lineno"] != float64(42) {
		t.Fatalf("unexpected original panic frame: %#v", frame)
	}
}

func TestLogHandlerIgnoresErrorAttributesBelowErrorLevel(t *testing.T) {
	capturer, requests := newTestCapturer(t, "", nil)
	logger := slog.New(capturer.Handler(slog.NewTextHandler(io.Discard, &slog.HandlerOptions{Level: slog.LevelInfo})))
	logger.Info("informational context", "error", errors.New("not an exception"))
	logger.Warn("recoverable context", "error", errors.New("also not an exception"))
	closeCapturer(t, capturer)

	select {
	case request := <-requests:
		t.Fatalf("low-severity error attributes produced a PostHog event: %#v", request.body)
	default:
	}
}

type observedHandler struct {
	slog.Handler
	message string
	seen    chan struct{}
	once    sync.Once
}

func (h *observedHandler) Enabled(context.Context, slog.Level) bool { return true }

func (h *observedHandler) Handle(ctx context.Context, record slog.Record) error {
	if record.Message == h.message {
		h.once.Do(func() { close(h.seen) })
	}
	return h.Handler.Handle(ctx, record)
}

func TestFailedPostHogSendDoesNotCaptureItsOwnWarning(t *testing.T) {
	warningLogged := make(chan struct{})
	capturer, requests := newTestCapturer(t, "", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	})
	previous := slog.Default()
	slog.SetDefault(slog.New(capturer.Handler(&observedHandler{
		Handler: slog.DiscardHandler, message: "PostHog exception batch failed", seen: warningLogged,
	})))
	t.Cleanup(func() { slog.SetDefault(previous) })

	for i := 0; i < flushAt; i++ {
		capturer.Capture(errors.New("original exception"), true)
	}
	select {
	case request := <-requests:
		if len(request.body["batch"].([]any)) != flushAt {
			t.Fatalf("first failed request had an unexpected batch: %#v", request.body)
		}
	case <-time.After(time.Second):
		t.Fatal("the initial exception batch was not sent")
	}
	select {
	case <-warningLogged:
	case <-time.After(time.Second):
		t.Fatal("the failed batch warning was not logged")
	}
	closeCapturer(t, capturer)

	select {
	case request := <-requests:
		t.Fatalf("the export warning created another exception batch: %#v", request.body)
	default:
	}
}

func TestSentryHandlerForwardsRawErrorWithoutAnActiveSentryClient(t *testing.T) {
	capturer, requests := newTestCapturer(t, "", nil)
	logger := slog.New(sentryx.Handler(capturer.Handler(slog.DiscardHandler)))
	original := &testError{message: "original request failure"}
	logger.Error("request failed", "error", original)
	closeCapturer(t, capturer)

	request := <-requests
	event := request.body["batch"].([]any)[0].(map[string]any)
	exception := event["properties"].(map[string]any)["$exception_list"].([]any)[0].(map[string]any)
	if exception["value"] != "original request failure" {
		t.Fatalf("PostHog received %v, not the original error value", exception["value"])
	}
}

func TestRecoverCapturesAndRepanicsTheSameValue(t *testing.T) {
	capturer, requests := newTestCapturer(t, "", nil)
	original := &testError{message: "panic value"}
	handler := capturer.Recover(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { panic(original) }))
	var recovered any
	func() {
		defer func() { recovered = recover() }()
		handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/", nil))
	}()
	if recovered != original {
		t.Fatalf("recovered value %v is not the original object", recovered)
	}
	closeCapturer(t, capturer)

	request := <-requests
	event := request.body["batch"].([]any)[0].(map[string]any)
	exception := event["properties"].(map[string]any)["$exception_list"].([]any)[0].(map[string]any)
	if exception["value"] != "panic value" || exception["mechanism"].(map[string]any)["handled"] != false {
		t.Fatalf("unexpected recovered exception: %#v", exception)
	}
}

func TestCaptureDoesNotWaitForBlockedPostHogNetworkIO(t *testing.T) {
	entered := make(chan struct{})
	release := make(chan struct{})
	var once sync.Once
	capturer, _ := newTestCapturer(t, "", func(w http.ResponseWriter, _ *http.Request) {
		once.Do(func() { close(entered) })
		<-release
		w.WriteHeader(http.StatusOK)
	})
	for i := 0; i < flushAt; i++ {
		capturer.Capture(&testError{message: "queued"}, true)
	}
	select {
	case <-entered:
	case <-time.After(time.Second):
		t.Fatal("the threshold batch did not start")
	}

	captured := make(chan struct{})
	go func() {
		capturer.Capture(&testError{message: "while transport is blocked"}, true)
		close(captured)
	}()
	select {
	case <-captured:
	case <-time.After(time.Second):
		t.Fatal("Capture waited for the blocked network request")
	}
	close(release)
	closeCapturer(t, capturer)
}

func TestHandlerWithEmptyAndNamedGroupPreservesErrorCapture(t *testing.T) {
	capturer, requests := newTestCapturer(t, "", nil)
	base := capturer.Handler(slog.DiscardHandler)
	if base.WithGroup("") != base {
		t.Fatal("WithGroup(\"\") did not return receiver unchanged")
	}
	logger := slog.New(base).WithGroup("http").With("error", &testError{message: "grouped failure"})
	logger.Error("request failed")
	closeCapturer(t, capturer)

	request := <-requests
	event := request.body["batch"].([]any)[0].(map[string]any)
	exception := event["properties"].(map[string]any)["$exception_list"].([]any)[0].(map[string]any)
	if exception["value"] != "grouped failure" {
		t.Fatalf("PostHog received %v, want grouped failure", exception["value"])
	}
}
