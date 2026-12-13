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

func TestDefaultMetaTagsUseWorkAdventureValues(t *testing.T) {
	got := DefaultMetaTags()
	want := map[string]any{
		"title":         "WorkAdventure",
		"description":   "Organize your online event in WorkAdventure to recreate spontaneous social interactions. Connect, collaborate and have fun with your teammates and attendees.",
		"author":        "WorkAdventure team",
		"provider":      "WorkAdventure",
		"favIcons":      []map[string]string{{"rel": "icon", "sizes": "512x512", "src": "/static/images/favicons/favicon-512x512.svg"}},
		"manifestIcons": []map[string]string{{"src": "/static/images/favicons/icon-512x512.png", "sizes": "512x512", "type": "image/png"}},
		"appName":       "WorkAdventure",
		"shortAppName":  "WA",
		"themeColor":    "#1B2A41",
		"cardImage":     "https://workadventu.re/images/general/logo-og.png",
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
	if second["title"] != "WorkAdventure" || second["favIcons"].([]map[string]string)[0]["src"] != "/static/images/favicons/favicon-512x512.svg" {
		t.Fatalf("default values were shared between calls: %#v", second)
	}
}

func TestLocalAdminMapDetailsPreservesUpstreamPathHandling(t *testing.T) {
	localAdmin, err := NewLocal(&config.Config{
		StartRoomURL:        "/_/global/maps.test/starter/map.json",
		PublicMapStorageURL: "https://maps.test",
		EnableMapEditor:     true,
	})
	if err != nil {
		t.Fatal(err)
	}

	rootDetails, err := localAdmin.MapDetails(context.Background(), MapQuery{PlayURI: "https://play.test/"})
	if err != nil || rootDetails.Raw["redirectUrl"] != "https://play.test/_/global/maps.test/starter/map.json" {
		t.Fatalf("root redirect = %#v, err = %v", rootDetails.Raw, err)
	}

	tmjDetails, err := localAdmin.MapDetails(context.Background(), MapQuery{PlayURI: "https://play.test/~/room.tmj"})
	if err != nil || tmjDetails.Raw["redirectUrl"] != "https://play.test/~/room.wam" {
		t.Fatalf(".tmj redirect = %#v, err = %v", tmjDetails.Raw, err)
	}

	relDetails, err := localAdmin.MapDetails(context.Background(), MapQuery{PlayURI: "/~/room.wam"})
	if err != nil || relDetails.Raw["wamUrl"] != "https://maps.test/room.wam" || relDetails.Raw["canEdit"] != true {
		t.Fatalf("relative editable room = %#v, err = %v", relDetails.Raw, err)
	}

	unsupported, err := localAdmin.MapDetails(context.Background(), MapQuery{PlayURI: "https://play.test/invalid/path"})
	if err != nil || unsupported.Raw["code"] != "UNSUPPORTED_URL_FORMAT" {
		t.Fatalf("unsupported path = %#v, err = %v", unsupported.Raw, err)
	}
}

func TestLocalAdminMetadataUsesEnableTutorial(t *testing.T) {
	for _, enabled := range []bool{false, true} {
		localAdmin, err := NewLocal(&config.Config{
			StartRoomURL:   "/_/global/maps.test/starter/map.json",
			EnableTutorial: enabled,
		})
		if err != nil {
			t.Fatal(err)
		}
		details, err := localAdmin.MapDetails(context.Background(), MapQuery{PlayURI: "https://other.test/_/global/maps.test/tests/E2E/empty.json?token=ignored#section"})
		if err != nil {
			t.Fatal(err)
		}
		metadata := details.Raw["metadata"].(map[string]any)
		if got, ok := metadata["enableTutorial"].(bool); !ok || got != enabled || len(metadata) != 1 {
			t.Fatalf("enableTutorial=%v metadata = %#v", enabled, metadata)
		}
	}
}

func TestLocalAdminMapDetailsResponsesDoNotShareMutableState(t *testing.T) {
	localAdmin, err := NewLocal(&config.Config{
		StartRoomURL:   "/_/global/maps.test/starter/map.json",
		EnableTutorial: true,
	})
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
			details, err := localAdmin.MapDetails(context.Background(), MapQuery{PlayURI: "https://play.test/_/global/maps.test/tests/E2E/empty.json"})
			if err != nil {
				errCh <- err
				return
			}
			metadata := details.Raw["metadata"].(map[string]any)
			metadata["enableTutorial"] = false
			metadata["injected"] = true
		}()
	}
	wg.Wait()
	close(errCh)
	for err := range errCh {
		t.Error(err)
	}
	after, err := localAdmin.MapDetails(context.Background(), MapQuery{PlayURI: "https://play.test/_/global/maps.test/tests/E2E/empty.json"})
	if err != nil {
		t.Fatal(err)
	}
	metadata := after.Raw["metadata"].(map[string]any)
	if metadata["enableTutorial"] != true || len(metadata) != 1 {
		t.Fatalf("concurrent calls leaked mutations: %#v", metadata)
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
