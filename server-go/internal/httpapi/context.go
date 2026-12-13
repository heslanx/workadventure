package httpapi

import (
	"bytes"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/workadventure/workadventure/server-go/internal/config"
)

func frontContext(api *API, r *http.Request, meta map[string]any, primary, background, authToken string) map[string]any {
	capabilities, _ := json.Marshal(api.admin.Capabilities())
	env, _ := json.Marshal(api.cfg.FrontEnv)
	observability := api.cfg.Observability
	if observability.Environment == "" {
		observability.Environment = api.cfg.NodeEnv
	}
	posthogContext := browserContext(observability)
	script := "window.env = " + string(env) + "\nwindow.capabilities = " + string(capabilities) + "\nwindow.posthogContext = " + posthogContext
	return map[string]any{
		"url":                       fullURL(r),
		"canonicalUrl":              canonicalURL(fullURL(r)),
		"script":                    script,
		"posthogContext":            posthogContext,
		"posthogApiKey":             dereference(api.cfg.FrontEnv.PosthogAPIKey),
		"posthogUrl":                dereference(api.cfg.FrontEnv.PosthogURL),
		"posthogReplayDisabled":     !api.cfg.PostHogReplay.Enabled,
		"posthogReplaySampleRate":   api.cfg.PostHogReplay.SampleRate,
		"msApplicationTileImage":    lastFavIcon(meta["favIcons"]),
		"authToken":                 authToken,
		"googleDrivePickerClientId": api.cfg.GoogleDrivePickerClientID,
		"assetsOrigin":              origin(api.cfg.AssetsURL),
		"cssVariablesOverride":      cssOverride(primary, background),
	}
}

func browserContext(observability config.Observability) string {
	environment := observability.Environment
	if environment == "" {
		environment = "development"
	}
	release := observability.Release
	if release == "" {
		release = "unknown"
	}
	var buffer bytes.Buffer
	encoder := json.NewEncoder(&buffer)
	encoder.SetEscapeHTML(false)
	_ = encoder.Encode(map[string]string{"service": "browser", "environment": environment, "release": release})
	return strings.ReplaceAll(strings.TrimSpace(buffer.String()), "<", string(rune(0x5c))+"u003c")
}

func dereference(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}
