package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/workadventure/workadventure/server-go/internal/admin"
)

func (api *API) manifest(w http.ResponseWriter, r *http.Request) {
	values := r.URL.Query()["url"]
	if len(values) != 1 {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusBadRequest)
		_, _ = w.Write([]byte(`["Parameter url: Required"]`))
		return
	}
	pageURL := values[0]
	meta := admin.DefaultMetaTags()
	resolved := false
	if api.cfg.AdminAPIURL != "" {
		ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
		details, err := api.admin.MapDetails(ctx, admin.MapQuery{PlayURI: pageURL})
		cancel()
		if err == nil && details.Metatags != nil {
			mergeMetaTags(meta, details.Metatags)
			resolved = true
		}
	}
	if !resolved && mapBot(r.UserAgent()) {
		ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
		api.mapMetaTagsForURL(ctx, canonicalURL(pageURL), meta)
		cancel()
	}

	w.Header().Set("Content-Type", "application/manifest+json")
	_ = json.NewEncoder(w).Encode(buildManifest(meta, pageURL, requestProtocol(r), requestHostname(r)))
}

func buildManifest(meta map[string]any, pageURL, protocol, hostname string) map[string]any {
	startURL := strings.Replace(pageURL, protocol+"://"+hostname, "", 1)
	return map[string]any{
		"short_name": meta["title"], "name": meta["title"], "icons": meta["manifestIcons"],
		"start_url": startURL, "background_color": meta["themeColor"],
		"display_override": []string{"window-control-overlay", "minimal-ui"},
		"display":          "standalone", "orientation": "portrait-primary", "scope": "/", "lang": "en",
		"theme_color": meta["themeColor"],
		"shortcuts": []map[string]any{{
			"name": meta["title"], "short_name": meta["title"], "description": meta["description"], "url": "/",
			"icons": []map[string]string{{"src": "/static/images/favicons/android-icon-192x192.png", "sizes": "192x192", "type": "image/png"}},
		}},
		"description": meta["description"], "screenshots": []any{},
		"related_applications": []map[string]string{
			{"platform": "web", "url": "https://workadventu.re"},
			{"platform": "play", "url": "https://play.workadventu.re"},
		},
	}
}

func requestProtocol(r *http.Request) string {
	if forwarded := r.Header.Get("X-Forwarded-Proto"); forwarded != "" {
		return strings.TrimSpace(strings.Split(forwarded, ",")[0])
	}
	if r.TLS != nil {
		return "https"
	}
	return "http"
}

func requestHostname(r *http.Request) string {
	host := r.Header.Get("X-Forwarded-Host")
	if host == "" {
		host = r.Host
	}
	if i := strings.IndexByte(host, ','); i >= 0 {
		host = strings.TrimSpace(host[:i])
	}
	u, err := url.Parse("//" + host)
	if err == nil && u.Hostname() != "" {
		return u.Hostname()
	}
	return host
}
