package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/workadventure/workadventure/server-go/internal/admin"
)

// mapMetaTags gives a link preview the name and description of the map, for bots only: reading the map costs a
// fetch (MetaTagsBuilder of the pusher). Any failure keeps the defaults.
func (api *API) mapMetaTags(r *http.Request, meta map[string]any) {
	if api.maps == nil || !mapBot(r.UserAgent()) {
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()
	api.mapMetaTagsForURL(ctx, canonicalURL(fullURL(r)), meta)
}

func mapBot(userAgent string) bool {
	ua := strings.ToLower(userAgent)
	return strings.Contains(ua, "bot") || strings.Contains(ua, "facebook") || strings.Contains(ua, "preview")
}

func (api *API) mapMetaTagsForURL(ctx context.Context, room string, meta map[string]any) {
	if api.maps == nil {
		return
	}
	tiled, err := api.maps.TiledMap(ctx, room)
	if err != nil {
		return
	}
	var m struct {
		Properties []struct {
			Name  string `json:"name"`
			Value any    `json:"value"`
		} `json:"properties"`
	}
	if json.Unmarshal(tiled, &m) != nil {
		return
	}
	for _, p := range m.Properties {
		v, ok := p.Value.(string)
		switch {
		case !ok:
		case p.Name == "mapName":
			meta["title"] = admin.DefaultTitle + " - " + v
		case p.Name == "mapDescription":
			meta["description"] = v
		}
	}
}

func mergeMetaTags(meta, overrides map[string]any) {
	for key, value := range overrides {
		if value != nil {
			meta[key] = value
		}
	}
}
