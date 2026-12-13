package httpx

import (
	"bytes"
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/andybalholm/brotli"
)

func TestWriteJSONSendsTheStatusAndKeepsHTMLCharacters(t *testing.T) {
	w := httptest.NewRecorder()
	WriteJSON(w, http.StatusCreated, map[string]string{"a": "<b>&"})
	if w.Code != http.StatusCreated || w.Header().Get("Content-Type") != "application/json; charset=utf-8" || w.Body.String() != "{\"a\":\"<b>&\"}\n" {
		t.Fatalf("got %d %q %q", w.Code, w.Header().Get("Content-Type"), w.Body.String())
	}
}

func TestSendDocumentNegotiatesAndRoundTripsCompression(t *testing.T) {
	body := strings.Repeat("<main>WorkAdventure virtual office content</main>\n", 100)
	tests := []struct {
		name, accept, want string
	}{
		{name: "tie prefers Brotli", accept: "gzip;q=0.7, br;q=0.7", want: "br"},
		{name: "higher gzip quality", accept: "br;q=0.4, gzip;q=0.8", want: "gzip"},
		{name: "wildcard applies to unspecified gzip", accept: "*;q=1, br;q=0", want: "gzip"},
		{name: "explicit gzip zero overrides wildcard", accept: "br;q=0, gzip;q=0, *;q=1", want: ""},
		{name: "explicit gzip zero overrides x-gzip", accept: "br;q=0, gzip;q=0, x-gzip;q=1", want: ""},
		{name: "x-gzip alias", accept: "br;q=0, x-gzip;q=0.8", want: "gzip"},
		{name: "duplicate q uses last value", accept: "br;q=1;Q=0, gzip;q=0.5", want: "gzip"},
		{name: "duplicate coding uses last value", accept: "br;q=0.3, br;q=0, gzip;q=0.2", want: "gzip"},
		{name: "quality above one clamps", accept: "br;q=1.2, gzip;q=0.9", want: "br"},
		{name: "very large quality clamps", accept: "br;q=9999999999999999999999999999, gzip;q=0.9", want: "br"},
		{name: "invalid quality is zero", accept: "br;q=.8, gzip;q=invalid", want: ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/", nil)
			req.Header.Set("Accept-Encoding", tt.accept)
			w := httptest.NewRecorder()
			SendDocument(w, req, body, true)
			if got := w.Header().Get("Content-Encoding"); got != tt.want {
				t.Fatalf("Content-Encoding = %q, want %q", got, tt.want)
			}
			if tt.want == "" {
				if w.Body.String() != body {
					t.Fatal("identity response changed the document")
				}
				return
			}
			decoded := decodeDocument(t, tt.want, w.Body.Bytes())
			if string(decoded) != body {
				t.Fatal("compressed response did not round-trip")
			}
			if w.Body.Len() >= len(body) {
				t.Fatalf("compressed body length %d is not shorter than %d", w.Body.Len(), len(body))
			}
		})
	}
}

func TestSendDocumentPreservesVaryAndSkipsCompressionWhenDisabled(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Accept-Encoding", "br, gzip")
	w := httptest.NewRecorder()
	w.Header().Set("Vary", "Origin")
	SendDocument(w, req, "<main>private-token-page</main>", false)

	if got := w.Header().Get("Content-Encoding"); got != "" {
		t.Fatalf("disabled compression set Content-Encoding = %q", got)
	}
	if got := w.Body.String(); got != "<main>private-token-page</main>" {
		t.Fatalf("body = %q", got)
	}
	vary := strings.Join(w.Header().Values("Vary"), ",")
	if !strings.Contains(vary, "Origin") || !strings.Contains(vary, "Accept-Encoding") {
		t.Fatalf("Vary = %q, want Origin and Accept-Encoding", vary)
	}
	if w.Header().Get("Cache-Control") != "no-cache" || w.Header().Get("Content-Type") != "text/html; charset=utf-8" {
		t.Fatalf("unexpected document headers: %#v", w.Header())
	}
}

func TestSendDocumentKeepsIdentityWhenCompressionIsNotSmaller(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Accept-Encoding", "gzip")
	w := httptest.NewRecorder()
	SendDocument(w, req, "short", true)
	if w.Header().Get("Content-Encoding") != "" || w.Body.String() != "short" {
		t.Fatalf("small identity response changed: header=%q body=%q", w.Header().Get("Content-Encoding"), w.Body.String())
	}
}

func decodeDocument(t *testing.T, encoding string, body []byte) []byte {
	t.Helper()
	var reader io.Reader
	switch encoding {
	case "br":
		reader = brotli.NewReader(bytes.NewReader(body))
	case "gzip":
		gzipReader, err := gzip.NewReader(bytes.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = gzipReader.Close() }()
		reader = gzipReader
	default:
		t.Fatalf("unsupported test encoding %q", encoding)
	}
	decoded, err := io.ReadAll(reader)
	if err != nil {
		t.Fatal(err)
	}
	return decoded
}
