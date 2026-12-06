package posthog

import (
	"reflect"
	"strings"
	"testing"
)

func TestSanitizePostHogExceptionProjectsAllowlistedFieldsAndRedactsSecrets(t *testing.T) {
	properties := map[string]any{
		"$exception_level":        "error",
		"$process_person_profile": false,
		"service":                 "pusher",
		"environment":             "test",
		"release":                 "release-1",
		"trace_id":                "trace-id",
		"entryPoint":              "pusher.error",
		"$geoip_disable":          true,
		"distinct_id":             "drop-me",
		"unknown":                 "drop-me-too",
		"$exception_list": []any{map[string]any{
			"type": "*errors.errorString",
			"value": "GET https://api.test/rooms/1?accessToken=secret#fragment Bearer abc.def.ghi " +
				"eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1In0.signature jane@example.test token=private " +
				"Authorization: Bearer header-secret",
			"extra":     "drop-this-frame-data",
			"mechanism": map[string]any{"type": "generic", "handled": true, "source": "request", "secret": "drop"},
			"stacktrace": map[string]any{
				"type": "raw", "extra": true,
				"frames": []any{map[string]any{
					"filename": "/Users/private/Developments/workadventure/internal/httpapi/httpapi.go",
					"function": "(*API).fail", "module": "httpapi", "lineno": 42.0, "in_app": true,
					"platform": "go", "password": "drop-me",
				}},
			},
		}},
	}

	got := SanitizePostHogException(properties)
	for _, key := range []string{"$exception_level", "$process_person_profile", "service", "environment", "release", "trace_id", "entryPoint", "$exception_list"} {
		if _, ok := got[key]; !ok {
			t.Errorf("allowlisted property %q was removed", key)
		}
	}
	for _, key := range []string{"$geoip_disable", "distinct_id", "unknown"} {
		if _, ok := got[key]; ok {
			t.Errorf("unlisted property %q escaped sanitization", key)
		}
	}
	exception := got["$exception_list"].([]any)[0].(map[string]any)
	value := exception["value"].(string)
	for _, secret := range []string{"accessToken=secret", "#fragment", "Bearer abc", "eyJhbGci", "jane@example.test", "token=private", "header-secret", "/Users/private", "workadventure"} {
		if strings.Contains(value, secret) {
			t.Errorf("exception value leaked %q: %s", secret, value)
		}
	}
	for _, marker := range []string{"[redacted]", "[jwt]", "[email]", "[source-path]"} {
		if !strings.Contains(value, marker) {
			t.Errorf("redacted value lacks %q: %s", marker, value)
		}
	}
	if _, ok := exception["extra"]; ok {
		t.Fatal("unknown exception field survived")
	}
	mechanism := exception["mechanism"].(map[string]any)
	if mechanism["handled"] != true || mechanism["type"] != "generic" {
		t.Fatalf("mechanism lost allowed fields: %#v", mechanism)
	}
	if _, ok := mechanism["secret"]; ok {
		t.Fatal("unknown mechanism field survived")
	}
	stack := exception["stacktrace"].(map[string]any)
	if _, ok := stack["extra"]; ok {
		t.Fatal("unknown stacktrace field survived")
	}
	frame := stack["frames"].([]any)[0].(map[string]any)
	if frame["filename"] != "[local-path]" || frame["function"] != "(*API).fail" || frame["lineno"] != 42.0 {
		t.Fatalf("frame projection was incorrect: %#v", frame)
	}
	if _, ok := frame["password"]; ok {
		t.Fatal("unknown frame field survived")
	}
}

func TestSanitizePostHogExceptionLeavesOrdinaryEventPropertiesUntouched(t *testing.T) {
	properties := map[string]any{"event": "room.visited", "email": "visible@example.test", "extra": 1}
	got := SanitizePostHogException(properties)
	if !reflect.DeepEqual(got, properties) {
		t.Fatalf("ordinary properties changed: %#v", got)
	}
}
