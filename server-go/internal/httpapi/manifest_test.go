package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"

	"github.com/workadventure/workadventure/server-go/internal/admin"
	"github.com/workadventure/workadventure/server-go/internal/config"
)

func TestManifestUsesWorkAdventureMetadataAndRequestProtocol(t *testing.T) {
	cfg := &config.Config{StartRoomURL: "/_/global/maps.test/starter/map.json", FrontEnv: config.FrontEnv{}}
	local, err := admin.NewLocal(cfg)
	if err != nil {
		t.Fatal(err)
	}
	api := &API{cfg: cfg, admin: local}
	pageURL := "https://play.test:8443/_/global/maps.test/a.json?utm_source=mail"
	r := httptest.NewRequest(http.MethodGet, "/manifest.json?url="+url.QueryEscape(pageURL), nil)
	r.Host = "play.test:3000"
	r.Header.Set("X-Forwarded-Proto", "https")
	r.Header.Set("X-Forwarded-Host", "play.test")
	w := httptest.NewRecorder()
	api.manifest(w, r)

	if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "application/manifest+json" {
		t.Fatalf("manifest response = %d %q", w.Code, w.Header().Get("Content-Type"))
	}
	var manifest map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &manifest); err != nil {
		t.Fatal(err)
	}
	if manifest["name"] != "WorkAdventure" || manifest["short_name"] != "WorkAdventure" || manifest["theme_color"] != "#1B2A41" {
		t.Fatalf("manifest brand values = %#v", manifest)
	}
	if manifest["start_url"] != ":8443/_/global/maps.test/a.json?utm_source=mail" {
		t.Fatalf("start_url = %q", manifest["start_url"])
	}
	related, ok := manifest["related_applications"].([]any)
	if !ok || len(related) != 2 {
		t.Fatalf("related_applications = %#v", manifest["related_applications"])
	}
	firstApp := related[0].(map[string]any)
	secondApp := related[1].(map[string]any)
	if firstApp["platform"] != "web" || firstApp["url"] != "https://workadventu.re" || secondApp["platform"] != "play" || secondApp["url"] != "https://play.workadventu.re" {
		t.Fatalf("related_applications = %#v", related)
	}
	shortcuts := manifest["shortcuts"].([]any)
	shortcut := shortcuts[0].(map[string]any)
	icons := shortcut["icons"].([]any)
	icon := icons[0].(map[string]any)
	if icon["src"] != "/static/images/favicons/android-icon-192x192.png" || icon["sizes"] != "192x192" {
		t.Fatalf("shortcut icon = %#v", icon)
	}
}

func TestManifestRequiresUrlAndServerJSONReturnsOnlyVersion(t *testing.T) {
	cfg := &config.Config{FrontEnv: config.FrontEnv{}}
	local, err := admin.NewLocal(cfg)
	if err != nil {
		t.Fatal(err)
	}
	api := &API{cfg: cfg, admin: local, version: "release-2"}
	missing := httptest.NewRecorder()
	api.manifest(missing, httptest.NewRequest(http.MethodGet, "/manifest.json", nil))
	if missing.Code != http.StatusBadRequest || missing.Body.String() != `["Parameter url: Required"]` {
		t.Fatalf("missing url response = %d %q", missing.Code, missing.Body.String())
	}

	version := httptest.NewRecorder()
	api.serverJSON(version, httptest.NewRequest(http.MethodGet, "/server.json", nil))
	if version.Code != http.StatusOK || version.Body.String() != `{"version":"release-2"}`+"\n" {
		t.Fatalf("server.json = %d %q", version.Code, version.Body.String())
	}
}
