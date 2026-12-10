package httpapi

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/workadventure/workadventure/server-go/internal/admin"
)

func TestFailPreservesAndSanitizesValidUpstreamErrorAPI(t *testing.T) {
	api := &API{}
	w := httptest.NewRecorder()
	r := httptest.NewRequest(http.MethodGet, "/woka/list", nil)
	api.fail(w, r, &admin.HTTPError{
		Method: http.MethodGet, URL: "https://admin.test/api/woka/list", Status: http.StatusServiceUnavailable,
		StatusText: "Service Unavailable",
		Body:       []byte(`{"status":"error","type":"retry","code":"NEW_VERSION","title":"Refresh","subtitle":"","details":"retry","timeToRetry":10,"canRetryManual":true,"unknown":"strip"}`),
	})

	if w.Code != http.StatusServiceUnavailable || w.Header().Get("Content-Type") != "application/json; charset=utf-8" {
		t.Fatalf("response = %d %q", w.Code, w.Header().Get("Content-Type"))
	}
	var body map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body["code"] != "NEW_VERSION" || body["timeToRetry"] != float64(10) {
		t.Fatalf("valid ErrorApiData changed: %#v", body)
	}
	if _, ok := body["unknown"]; ok {
		t.Fatal("unknown upstream data reached the client")
	}
}

func TestFailMapsInvalidUpstreamBodyWithoutReturningItsContents(t *testing.T) {
	api := &API{}
	w := httptest.NewRecorder()
	api.fail(w, httptest.NewRequest(http.MethodGet, "/woka/list", nil), &admin.HTTPError{
		Method: http.MethodGet, URL: "https://admin.test/api/woka/list", Status: http.StatusServiceUnavailable,
		StatusText: "Service Unavailable", Body: []byte(`not a valid public error`),
	})
	if w.Code != http.StatusServiceUnavailable || w.Body.String() != "An error occurred: 503 Request failed with status code 503" {
		t.Fatalf("invalid error response = %d %q", w.Code, w.Body.String())
	}
	if strings.Contains(w.Body.String(), "not a valid public error") {
		t.Fatal("unvalidated upstream body leaked")
	}
}

type levelRecorder struct {
	levels []slog.Level
}

func (r *levelRecorder) Enabled(context.Context, slog.Level) bool { return true }
func (r *levelRecorder) Handle(_ context.Context, rec slog.Record) error {
	r.levels = append(r.levels, rec.Level)
	return nil
}
func (r *levelRecorder) WithAttrs([]slog.Attr) slog.Handler { return r }
func (r *levelRecorder) WithGroup(string) slog.Handler      { return r }

func TestFailLogsUpstream4xxAsWarningAnd5xxAsError(t *testing.T) {
	rec := &levelRecorder{}
	prev := slog.Default()
	slog.SetDefault(slog.New(rec))
	t.Cleanup(func() { slog.SetDefault(prev) })

	api := &API{}
	api.fail(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/me", nil), &admin.HTTPError{
		Method: http.MethodGet, URL: "https://admin.test/api/me", Status: http.StatusNotFound, StatusText: "Not Found",
	})
	api.fail(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/me", nil), &admin.HTTPError{
		Method: http.MethodGet, URL: "https://admin.test/api/me", Status: http.StatusBadGateway, StatusText: "Bad Gateway",
	})

	if len(rec.levels) != 2 || rec.levels[0] != slog.LevelWarn || rec.levels[1] != slog.LevelError {
		t.Fatalf("logged levels = %v, want [WARN ERROR]", rec.levels)
	}
}
