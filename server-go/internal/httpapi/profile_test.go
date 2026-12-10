package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/workadventure/workadventure/server-go/internal/admin"
	"github.com/workadventure/workadventure/server-go/internal/auth"
	"github.com/workadventure/workadventure/server-go/internal/config"
)

func TestProfileRouteExistsWithoutOpenIDAndValidatesAccessToken(t *testing.T) {
	h, _ := newAPI(t)
	missing := get(h, http.MethodGet, "/profile", nil, nil)
	if missing.Code != http.StatusBadRequest || missing.Header().Get("Content-Type") != "application/json; charset=utf-8" {
		t.Fatalf("missing token response = %d %q", missing.Code, missing.Header().Get("Content-Type"))
	}
	var messages []string
	if err := json.Unmarshal(missing.Body.Bytes(), &messages); err != nil || len(messages) != 1 || messages[0] != "Parameter accessToken: Required" {
		t.Fatalf("validation response = %q, %v", missing.Body.String(), err)
	}

	unavailable := get(h, http.MethodGet, "/profile?accessToken=token", nil, nil)
	if unavailable.Code != http.StatusInternalServerError || unavailable.Body.String() != "Internal Server Error\n" {
		t.Fatalf("unconfigured OpenID response = %d %q", unavailable.Code, unavailable.Body.String())
	}
}

func TestProfileValidatesTheProviderTokenAndEscapesEveryClaim(t *testing.T) {
	provider := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/.well-known/openid-configuration":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"issuer": providerURL(r), "authorization_endpoint": providerURL(r) + "/authorize",
				"token_endpoint": providerURL(r) + "/token", "userinfo_endpoint": providerURL(r) + "/userinfo",
				"jwks_uri": providerURL(r) + "/jwks",
			})
		case "/userinfo":
			if r.Header.Get("Authorization") != "Bearer access-token" {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"email": `eve<&"'@example.test`, "name": `<img src=x onerror=alert(1)>`,
				"profile": "javascript:alert(1)", "tags": []string{"admin<&\"'", "editor"},
			})
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer provider.Close()

	cfg := &config.Config{OpenID: config.OpenID{ClientID: "client", Issuer: provider.URL}}
	local, err := admin.NewLocal(cfg)
	if err != nil {
		t.Fatal(err)
	}
	h := New(cfg, auth.New("secret"), local, NewFrontAssets("", "", "v1"), http.NotFoundHandler(), "1.0.0")
	w := get(h, http.MethodGet, "/profile?accessToken=access-token", nil, nil)
	page := w.Body.String()
	for _, want := range []string{
		`<!DOCTYPE>`,
		`Profile validated by domain:`,
		`Your email or application id:`,
		`eve&lt;&amp;&quot;&#39;@example.test`,
		`Your name:`,
		`&lt;img src=x onerror=alert(1)&gt;`,
		`Your access right:`,
		`admin&lt;&amp;&quot;&#39;, editor`,
		`src="/static/images/konclui/icon-192x192.png"`,
	} {
		if !strings.Contains(page, want) {
			t.Errorf("profile HTML lacks %q: %s", want, page)
		}
	}
	if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "text/html; charset=utf-8" ||
		w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("Referrer-Policy") != "no-referrer" {
		t.Fatalf("profile response = %d ct=%q cc=%q rp=%q", w.Code, w.Header().Get("Content-Type"), w.Header().Get("Cache-Control"), w.Header().Get("Referrer-Policy"))
	}
	if strings.Contains(page, `<img src=x onerror=alert(1)>`) || strings.Contains(page, `javascript:alert`) {
		t.Fatalf("untrusted profile claims were interpolated: %s", page)
	}
}

func TestProfileShowsNoInformationWhenOptionalClaimsAreAbsent(t *testing.T) {
	page := profileHTML("https://issuer.test", nil, nil, "", nil)
	if !strings.Contains(page, "No information about your profile provided 😱") {
		t.Fatalf("missing-profile message not rendered: %s", page)
	}
}

func TestSafeImageURLAcceptsOnlySafeRelativeOrHTTPURLs(t *testing.T) {
	tests := []struct{ input, want string }{
		{" /avatars/profile.png ", "/avatars/profile.png"},
		{"//evil.test/image.png", profileImageFallback},
		{"/\t/evil.test/image.png", profileImageFallback},
		{"/\\evil.test/image.png", profileImageFallback},
		{"javascript:alert(1)", profileImageFallback},
		{"data:image/svg+xml,<svg>", profileImageFallback},
		{"HTTPS://EXAMPLE.TEST:443/a b.png?q=a&x=1", "https://example.test/a%20b.png?q=a&amp;x=1"},
		{"HTTPS://EXAMPLE.TEST", "https://example.test/"},
		{"https://example.test?q=1", "https://example.test/?q=1"},
		{"http://example.test:80/icon.png", "http://example.test/icon.png"},
		{"https://user:password@example.test/icon.png", profileImageFallback},
	}
	for _, tt := range tests {
		t.Run(tt.input, func(t *testing.T) {
			if got := safeImageURL(tt.input); got != tt.want {
				t.Fatalf("safeImageURL(%q) = %q, want %q", tt.input, got, tt.want)
			}
		})
	}
}

func providerURL(r *http.Request) string { return "http://" + r.Host }
