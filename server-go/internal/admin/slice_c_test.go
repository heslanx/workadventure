package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"sync"
	"testing"

	"github.com/workadventure/workadventure/server-go/internal/config"
)

func TestDefaultMetaTagsUseKoncluiValues(t *testing.T) {
	got := DefaultMetaTags()
	want := map[string]any{
		"title":         "Koncluí",
		"description":   "Koncluí: o escritório virtual para encontrar sua equipe, conversar e colaborar em tempo real.",
		"author":        "Koncluí",
		"provider":      "Koncluí",
		"favIcons":      []map[string]string{{"rel": "icon", "sizes": "512x512", "src": "/static/images/konclui/icon.svg"}},
		"manifestIcons": []map[string]string{{"src": "/static/images/konclui/icon-512x512.png", "sizes": "512x512", "type": "image/png"}},
		"appName":       "Koncluí",
		"shortAppName":  "Koncluí",
		"themeColor":    "#03051A",
		"cardImage":     "",
	}
	for key, value := range want {
		if !jsonEqual(got[key], value) {
			t.Errorf("%s = %#v, want %#v", key, got[key], value)
		}
	}
}

func TestDefaultMetaTagsDoNotShareMutableValues(t *testing.T) {
	first := DefaultMetaTags()
	first["title"] = "changed"
	first["favIcons"].([]map[string]string)[0]["src"] = "changed"
	second := DefaultMetaTags()
	if second["title"] != "Koncluí" || second["favIcons"].([]map[string]string)[0]["src"] != "/static/images/konclui/icon.svg" {
		t.Fatalf("default values were shared between calls: %#v", second)
	}
}

func TestRoomPathKeyMatchesBrowserPathname(t *testing.T) {
	backslash := "https://a.test/~/a\\b?ignored=1"
	cases := map[string]string{
		"http://a.test/~/a b.wam":            "/~/a%20b.wam",
		"https://a.test/~/café.wam":          "/~/caf%C3%A9.wam",
		"https://a.test/~/a%2Fb.wam":         "/~/a%2Fb.wam",
		"https://a.test/~/x/../a.wam":        "/~/a.wam",
		"https://a.test//~/a.wam":            "//~/a.wam",
		"https://a.test/~/a{b}|c[h]!()*.wam": "/~/a%7Bb%7D|c[h]!()*.wam",
		backslash:                            "/~/a/b",
		"https://a.test/~/a%5Cb":             "/~/a%5Cb",
		"https://a.test/~/x/%2e%2e/a.wam":    "/~/a.wam",
		"https://a.test":                     "/",
	}
	for input, want := range cases {
		t.Run(input, func(t *testing.T) {
			got, err := roomPathKey(input)
			if err != nil {
				t.Fatal(err)
			}
			if got != want {
				t.Fatalf("roomPathKey(%q) = %q, want %q", input, got, want)
			}
		})
	}
	if _, err := roomPathKey("/relative/path"); err == nil {
		t.Fatal("relative URI must not produce a browser pathname")
	}
}

func TestLocalAdminRoomMetadataOverridesDefaultsByPath(t *testing.T) {
	const roomPath = "/_/global/maps.test/tests/E2E/empty.json"
	cfg := &config.Config{
		StartRoomURL:   "/_/global/maps.test/starter/map.json",
		EnableTutorial: true,
		LocalAdminRoomMetadata: config.RoomMetadata{roomPath: {
			"enableTutorial": json.RawMessage(`false`),
			"nested":         json.RawMessage(`{"replacement":true}`),
		}},
	}
	localAdmin, err := NewLocal(cfg)
	if err != nil {
		t.Fatal(err)
	}

	details, err := localAdmin.MapDetails(context.Background(), MapQuery{PlayURI: "https://other.test" + roomPath + "?token=ignored#section"})
	if err != nil {
		t.Fatal(err)
	}
	metadata := details.Raw["metadata"].(map[string]any)
	encoded, err := json.Marshal(metadata)
	if err != nil {
		t.Fatal(err)
	}
	var got map[string]any
	if err := json.Unmarshal(encoded, &got); err != nil {
		t.Fatal(err)
	}
	if got["enableTutorial"] != false || !jsonEqual(got["nested"], map[string]any{"replacement": true}) {
		t.Fatalf("room overrides were not applied shallowly: %s", encoded)
	}

	unlisted, err := localAdmin.MapDetails(context.Background(), MapQuery{PlayURI: "https://other.test/_/global/maps.test/other.json"})
	if err != nil {
		t.Fatal(err)
	}
	defaultMetadata := unlisted.Raw["metadata"].(map[string]any)
	if string(defaultMetadata["enableTutorial"].(json.RawMessage)) != "true" || len(defaultMetadata) != 1 {
		t.Fatalf("unlisted room did not keep only the default: %#v", defaultMetadata)
	}
}

func TestLocalAdminRoomMetadataResponsesOwnTheirRawValues(t *testing.T) {
	const roomPath = "/_/global/maps.test/tests/E2E/empty.json"
	raw := json.RawMessage(`{"value":1}`)
	cfg := &config.Config{
		StartRoomURL: "/_/global/maps.test/starter/map.json",
		LocalAdminRoomMetadata: config.RoomMetadata{roomPath: {
			"nested": raw,
		}},
	}
	localAdmin, err := NewLocal(cfg)
	if err != nil {
		t.Fatal(err)
	}

	const readers = 32
	var wg sync.WaitGroup
	errCh := make(chan error, readers)
	for range readers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			details, err := localAdmin.MapDetails(context.Background(), MapQuery{PlayURI: "https://play.test" + roomPath})
			if err != nil {
				errCh <- err
				return
			}
			metadata := details.Raw["metadata"].(map[string]any)
			value := metadata["nested"].(json.RawMessage)
			value[2] = 'x'
		}()
	}
	wg.Wait()
	close(errCh)
	for err := range errCh {
		t.Error(err)
	}
	if string(cfg.LocalAdminRoomMetadata[roomPath]["nested"]) != `{"value":1}` {
		t.Fatalf("a response mutated shared config: %s", cfg.LocalAdminRoomMetadata[roomPath]["nested"])
	}
}

func TestHTTPErrorPreservesStatusBodyAndStableMessage(t *testing.T) {
	const body = `{"status":"error","type":"error","code":"unavailable","title":"Busy","subtitle":"","details":"try again"}`
	admin, _ := fakeAdmin(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/woka/list" {
			t.Fatalf("unexpected request path %q", r.URL.Path)
		}
		w.WriteHeader(http.StatusServiceUnavailable)
		_, _ = w.Write([]byte(body))
	})

	_, err := admin.WokaList(context.Background(), "https://play.test/room", "user")
	var upstream *HTTPError
	if !errors.As(err, &upstream) {
		t.Fatalf("error = %T %v, want *HTTPError", err, err)
	}
	if upstream.Status != http.StatusServiceUnavailable || upstream.StatusText != "Service Unavailable" || string(upstream.Body) != body {
		t.Fatalf("upstream details were lost: %+v", upstream)
	}
	if upstream.URL != admin.cfg.AdminAPIURL+"/api/woka/list" || upstream.Error() != "GET /api/woka/list: 503 Service Unavailable" ||
		upstream.Message() != "Request failed with status code 503" {
		t.Fatalf("unexpected stable error shape: %+v, %q", upstream, upstream.Error())
	}
}

func TestParseErrorAPIValidatesAndStripsUnknownKeys(t *testing.T) {
	body := []byte(`{"status":"error","type":"retry","code":"NEW_VERSION","title":"Please refresh","subtitle":"New version available","details":"A new version is available. Please refresh your window","image":"/resources/icons/new_version.png","buttonTitle":"Refresh","timeToRetry":999999,"canRetryManual":true,"unknown":"drop"}`)
	got, ok := ParseErrorAPI(body)
	if !ok {
		t.Fatal("valid ErrorApiData was rejected")
	}
	var decoded map[string]any
	if err := json.Unmarshal(got, &decoded); err != nil {
		t.Fatal(err)
	}
	if _, exists := decoded["unknown"]; exists {
		t.Fatalf("unknown key was not stripped: %s", got)
	}
	if decoded["code"] != "NEW_VERSION" || decoded["timeToRetry"] != float64(999999) {
		t.Fatalf("validated fields changed: %s", got)
	}
	if _, ok := ParseErrorAPI([]byte(`{"status":"error","type":"retry"}`)); ok {
		t.Fatal("invalid ErrorApiData was accepted")
	}
}

func jsonEqual(got, want any) bool {
	gotJSON, gotErr := json.Marshal(got)
	wantJSON, wantErr := json.Marshal(want)
	return gotErr == nil && wantErr == nil && string(gotJSON) == string(wantJSON)
}
