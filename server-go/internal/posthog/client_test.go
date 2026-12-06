package posthog

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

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
