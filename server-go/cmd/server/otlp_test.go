package main

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/workadventure/workadventure/server-go/internal/config"
)

func TestConfigureOTLPExportsLogsMetricsAndTracesWithoutSendingPostHogTokenToCustomEndpoint(t *testing.T) {
	type request struct {
		path, authorization string
		body                string
	}
	var mu sync.Mutex
	var requests []request
	collector := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		mu.Lock()
		requests = append(requests, request{r.URL.Path, r.Header.Get("Authorization"), string(body)})
		mu.Unlock()
		w.WriteHeader(http.StatusAccepted)
	}))
	defer collector.Close()

	cfg := &config.Config{
		Observability: config.Observability{Enabled: true, SampleRate: 1, OTLPEndpoint: collector.URL},
		PostHog:       config.PostHog{Active: true, APIKey: "posthog-secret", URL: "https://posthog.example"},
	}
	text := slog.NewTextHandler(io.Discard, nil)
	exporter, handler := configureOTLP(cfg, text, text)
	if exporter == nil {
		t.Fatal("valid observability configuration starts the exporter")
	}

	slog.New(handler).Info("integration log")
	response := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "http://server.test/rooms/one?token=not-exported", nil)
	exporter.Middleware(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})).ServeHTTP(response, req)
	if response.Code != http.StatusNoContent {
		t.Fatalf("instrumented handler returned %d, want %d", response.Code, http.StatusNoContent)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	if err := exporter.Close(ctx); err != nil {
		t.Fatalf("exporter close: %v", err)
	}

	mu.Lock()
	defer mu.Unlock()
	seen := map[string]bool{}
	for _, got := range requests {
		seen[got.path] = true
		if got.authorization != "" || strings.Contains(got.body, "posthog-secret") {
			t.Errorf("custom endpoint received PostHog credentials on %s", got.path)
		}
		if strings.Contains(got.body, "token=not-exported") {
			t.Errorf("request query was exported on %s", got.path)
		}
		if got.path == "/v1/logs" && !strings.Contains(got.body, "integration log") {
			t.Errorf("configured log handler did not export the record: %s", got.body)
		}
		if got.path == "/v1/traces" && !strings.Contains(got.body, "rooms/one") {
			t.Errorf("configured middleware did not export the request path: %s", got.body)
		}
	}
	for _, path := range []string{"/v1/logs", "/v1/metrics", "/v1/traces"} {
		if !seen[path] {
			t.Errorf("configured exporter did not send %s", path)
		}
	}
}
