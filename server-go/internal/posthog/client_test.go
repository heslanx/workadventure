package posthog

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"
	"weak"

	"github.com/google/uuid"
)

type capturedRequest struct {
	path string
	body map[string]any
}

func newTestCapturer(t *testing.T, mode string, handle func(http.ResponseWriter, *http.Request)) (*Capturer, <-chan capturedRequest) {
	t.Helper()
	t.Setenv("POSTHOG_CAPTURE_MODE", mode)
	requests := make(chan capturedRequest, 8)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer r.Body.Close()
		body, err := io.ReadAll(r.Body)
		if err != nil {
			t.Errorf("read request: %v", err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		var payload map[string]any
		if err := json.Unmarshal(body, &payload); err != nil {
			t.Errorf("decode request: %v", err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		requests <- capturedRequest{path: r.URL.Path, body: payload}
		if handle != nil {
			handle(w, r)
			return
		}
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(server.Close)
	capturer, err := New(Config{
		Active: true, APIKey: "test-project-key", URL: server.URL,
		Service: "pusher", Environment: "test", Release: "release-1",
	})
	if err != nil {
		t.Fatal(err)
	}
	return capturer, requests
}

func closeCapturer(t *testing.T, capturer *Capturer) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if err := capturer.Close(ctx); err != nil {
		t.Fatal(err)
	}
}

func TestExceptionCaptureUsesV0AndV1PostHogWireFormats(t *testing.T) {
	for _, test := range []struct {
		name, mode, path, timestampKey string
	}{
		{name: "default v0", path: "/batch/", timestampKey: "sent_at"},
		{name: "v1", mode: "v1", path: "/i/v1/analytics/events", timestampKey: "created_at"},
	} {
		t.Run(test.name, func(t *testing.T) {
			capturer, requests := newTestCapturer(t, test.mode, nil)
			capturer.Capture(errors.New("connection refused"), true)
			closeCapturer(t, capturer)

			request := <-requests
			if request.path != test.path || request.body["api_key"] != "test-project-key" || request.body[test.timestampKey] == nil {
				t.Fatalf("unexpected PostHog envelope: %+v", request)
			}
			otherTimestamp := "sent_at"
			if test.timestampKey == "sent_at" {
				otherTimestamp = "created_at"
			}
			if request.body[otherTimestamp] != nil {
				t.Fatalf("unexpected timestamp field %q in envelope", otherTimestamp)
			}
			batch, ok := request.body["batch"].([]any)
			if !ok || len(batch) != 1 {
				t.Fatalf("batch = %#v, want one event", request.body["batch"])
			}
			event := batch[0].(map[string]any)
			if event["event"] != "$exception" || event["distinct_id"] == "" || event["timestamp"] == nil {
				t.Fatalf("unexpected exception event: %#v", event)
			}
			properties := event["properties"].(map[string]any)
			if properties["service"] != "pusher" || properties["environment"] != "test" || properties["release"] != "release-1" ||
				properties["entryPoint"] != "pusher.error" || properties["$process_person_profile"] != false || properties["$geoip_disable"] != true {
				t.Fatalf("unexpected exception properties: %#v", properties)
			}
			exceptions := properties["$exception_list"].([]any)
			exception := exceptions[0].(map[string]any)
			if exception["value"] != "connection refused" {
				t.Fatalf("exception value = %#v", exception["value"])
			}
			mechanism := exception["mechanism"].(map[string]any)
			if mechanism["handled"] != true {
				t.Fatalf("handled = %#v", mechanism["handled"])
			}
			id, err := uuid.Parse(event["uuid"].(string))
			if err != nil || id.Version() != uuid.Version(7) || id.Variant() != uuid.RFC4122 {
				t.Fatalf("event UUID is not RFC 4122 v7: %v, %v", id, err)
			}
		})
	}
}

func TestCaptureDeduplicatesOnlyTheSamePointerError(t *testing.T) {
	capturer, requests := newTestCapturer(t, "", nil)
	shared := &testError{message: "same error"}
	capturer.Capture(shared, true)
	capturer.Capture(shared, false)
	capturer.Capture(&testError{message: "same error"}, true)
	capturer.Capture("plain panic", false)
	capturer.Capture("plain panic", false)
	closeCapturer(t, capturer)

	request := <-requests
	batch := request.body["batch"].([]any)
	if len(batch) != 4 {
		t.Fatalf("captured %d events, want one for the shared pointer and separate value captures", len(batch))
	}
}

func queuedEvents(capturer *Capturer) int {
	capturer.mu.Lock()
	defer capturer.mu.Unlock()
	return len(capturer.events)
}

func drainQueue(capturer *Capturer) {
	capturer.mu.Lock()
	capturer.events = capturer.events[:0]
	capturer.mu.Unlock()
}

func TestCaptureTreatsChangedValueAtTheSamePointerIdentityAsANewError(t *testing.T) {
	capturer, requests := newTestCapturer(t, "", nil)
	reused := &testError{message: "first body"}
	capturer.Capture(reused, true)
	reused.message = "second body"
	capturer.Capture(reused, true)
	capturer.Capture(reused, true)
	closeCapturer(t, capturer)

	batch := (<-requests).body["batch"].([]any)
	if len(batch) != 2 {
		t.Fatalf("captured %d events, want one per distinct value at the reused pointer identity", len(batch))
	}
	var values []string
	for _, event := range batch {
		exception := event.(map[string]any)["properties"].(map[string]any)["$exception_list"].([]any)[0].(map[string]any)
		values = append(values, exception["value"].(string))
	}
	if values[0] != "first body" || values[1] != "second body" {
		t.Fatalf("captured values = %q", values)
	}
}

func TestCaptureEvictsTheOldestIdentityOnceTheSeenSetIsFull(t *testing.T) {
	capturer, _ := newTestCapturer(t, "", nil)
	capturer.cancel()
	<-capturer.done
	oldest, second, newest := &testError{message: "oldest"}, &testError{message: "second"}, &testError{message: "newest"}
	capturer.Capture(oldest, true)
	capturer.Capture(second, true)
	capturer.mu.Lock()
	for i := 1; i <= maxSeen-2; i++ {
		capturer.remember(errorIdentity{digest: [32]byte{byte(i), byte(i >> 8)}})
	}
	capturer.mu.Unlock()
	capturer.Capture(newest, true)
	drainQueue(capturer)

	capturer.Capture(newest, true)
	if got := queuedEvents(capturer); got != 0 {
		t.Fatalf("newest retained error was queued again: %d events", got)
	}
	capturer.Capture(second, true)
	if got := queuedEvents(capturer); got != 0 {
		t.Fatalf("second-oldest retained error was queued again: %d events", got)
	}
	capturer.Capture(oldest, true)
	if got := queuedEvents(capturer); got != 1 {
		t.Fatalf("evicted oldest error queued %d events, want 1", got)
	}
}

func TestSeenSetRetainsNoReferenceToCapturedErrors(t *testing.T) {
	capturer, _ := newTestCapturer(t, "", nil)
	defer closeCapturer(t, capturer)
	capturer.Capture(&testError{message: "password=hunter2 response body"}, true)

	seen := reflect.ValueOf(capturer.seen)
	if size := seen.Type().Elem().Size(); size != 0 {
		t.Fatalf("seen values occupy %d bytes and can retain the source error", size)
	}
	key := seen.Type().Key()
	for i := 0; i < key.NumField(); i++ {
		field := key.Field(i)
		switch field.Type {
		case reflect.TypeFor[reflect.Type](), reflect.TypeFor[weak.Pointer[byte]](), reflect.TypeFor[[32]byte]():
		default:
			t.Fatalf("seen key field %s has type %s, which can reference error data", field.Name, field.Type)
		}
	}
	if seen.Len() != 1 {
		t.Fatalf("seen set has %d identities, want 1", seen.Len())
	}
}

type emptyError struct{}

func (*emptyError) Error() string { return "empty" }

var packageError = &testError{message: "package-level error"}

func TestCaptureDeduplicatesZeroSizedAndPackageLevelPointerErrors(t *testing.T) {
	capturer, requests := newTestCapturer(t, "", nil)
	empty := &emptyError{}
	capturer.Capture(empty, true)
	capturer.Capture(empty, true)
	capturer.Capture(packageError, true)
	capturer.Capture(packageError, true)
	closeCapturer(t, capturer)

	if batch := (<-requests).body["batch"].([]any); len(batch) != 2 {
		t.Fatalf("captured %d events, want one per error", len(batch))
	}
}

type testError struct{ message string }

func (e *testError) Error() string { return e.message }

func TestPostHogCaptureIsDisabledForInactiveConfiguration(t *testing.T) {
	capturer, err := New(Config{})
	if err != nil || capturer != nil {
		t.Fatalf("inactive config returned %v, %v", capturer, err)
	}
	if _, err := New(Config{Active: true, URL: "https://posthog.test"}); err == nil {
		t.Fatal("active config without an API key was accepted")
	}
}

func TestCaptureTransportFailureDoesNotEscapeOrCaptureItsOwnWarning(t *testing.T) {
	var requestStarted = make(chan struct{}, 1)
	capturer, requests := newTestCapturer(t, "", func(w http.ResponseWriter, _ *http.Request) {
		requestStarted <- struct{}{}
		w.WriteHeader(http.StatusInternalServerError)
	})
	capturer.Capture(errors.New("first failure"), true)
	closeCapturer(t, capturer)
	<-requestStarted
	request := <-requests
	if len(request.body["batch"].([]any)) != 1 {
		t.Fatalf("unexpected request after transport failure: %#v", request.body)
	}
	if strings.Contains(request.path, "token") {
		t.Fatalf("unexpected endpoint path %q", request.path)
	}
}

func TestCaptureSkipsAfterCloseWithoutQueuing(t *testing.T) {
	capturer, requests := newTestCapturer(t, "", nil)
	closeCapturer(t, capturer)
	capturer.Capture(errors.New("after close"), true)
	select {
	case req := <-requests:
		t.Fatalf("captured event after close: %#v", req.body)
	default:
	}
}
