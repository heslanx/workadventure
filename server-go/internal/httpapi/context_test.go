package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/workadventure/workadventure/server-go/internal/admin"
	"github.com/workadventure/workadventure/server-go/internal/config"
)

func TestBrowserContextEscapesLessThanBeforeScriptInsertion(t *testing.T) {
	got := browserContext(config.Observability{Environment: "</script>", Release: "<img src=x>"})
	if strings.Contains(got, "<") || !strings.Contains(got, string(rune(0x5c))+"u003c/script>") {
		t.Fatalf("browser context is not safe for a triple-brace script insertion: %s", got)
	}
	var decoded map[string]string
	if err := json.Unmarshal([]byte(got), &decoded); err != nil || decoded["service"] != "browser" || decoded["environment"] != "</script>" {
		t.Fatalf("browser context does not preserve its JSON values: %#v, %v", decoded, err)
	}
}

func TestFrontContextSuppliesPostHogReplayAndCanonicalValues(t *testing.T) {
	cfg := &config.Config{
		AssetsURL: "https://assets.test/base", NodeEnv: "production",
		Observability: config.Observability{Release: "release-7"},
		PostHogReplay: config.PostHogReplay{Enabled: true, SampleRate: 0.25},
		FrontEnv:      config.FrontEnv{PosthogAPIKey: stringPointer("project-key"), PosthogURL: stringPointer("https://events.test")},
	}
	local, err := admin.NewLocal(cfg)
	if err != nil {
		t.Fatal(err)
	}
	api := &API{cfg: cfg, admin: local}
	r := httptest.NewRequest(http.MethodGet, "https://play.test/_/global/maps.test/a.json?utm_source=mail", nil)
	context := frontContext(api, r, admin.DefaultMetaTags(), "#101010", "#202020", "")

	if context["posthogApiKey"] != "project-key" || context["posthogUrl"] != "https://events.test" || context["posthogReplayDisabled"] != false || context["posthogReplaySampleRate"] != 0.25 {
		t.Fatalf("PostHog page context = %#v", context)
	}
	if context["canonicalUrl"] != "https://play.test/_/global/maps.test/a.json" {
		t.Fatalf("canonical URL = %v", context["canonicalUrl"])
	}
	var posthog map[string]string
	if err := json.Unmarshal([]byte(context["posthogContext"].(string)), &posthog); err != nil {
		t.Fatal(err)
	}
	if posthog["service"] != "browser" || posthog["environment"] != "production" || posthog["release"] != "release-7" {
		t.Fatalf("PostHog context = %#v", posthog)
	}
	if !strings.Contains(context["script"].(string), "window.posthogContext = ") {
		t.Fatalf("script lacks browser context: %s", context["script"])
	}
}

func TestMapNameUsesWorkAdventureDefaultTitle(t *testing.T) {
	api := &API{maps: staticMap([]byte(`{"properties":[{"name":"mapName","value":"Planning"},{"name":"mapDescription","value":"Team room"}]}`))}
	meta := admin.DefaultMetaTags()
	r := httptest.NewRequest(http.MethodGet, "/_/global/maps.test/room.json", nil)
	r.Header.Set("User-Agent", "Googlebot")
	api.mapMetaTags(r, meta)
	if meta["title"] != "WorkAdventure - Planning" || meta["description"] != "Team room" {
		t.Fatalf("map metadata = %#v", meta)
	}
}

type staticMap []byte

func (m staticMap) TiledMap(context.Context, string) ([]byte, error) { return m, nil }

func stringPointer(value string) *string { return &value }
