package httpapi

import (
	"encoding/json"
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
