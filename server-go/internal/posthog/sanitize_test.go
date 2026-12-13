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

func sanitizedExceptionValue(t *testing.T, value string) string {
	t.Helper()
	got := SanitizePostHogException(map[string]any{"$exception_list": []any{map[string]any{"value": value}}})
	return got["$exception_list"].([]any)[0].(map[string]any)["value"].(string)
}

func TestSanitizePostHogExceptionRedactsQuotedCredentialsAndURLUserinfo(t *testing.T) {
	for _, test := range []struct {
		name, value string
		leaked      []string
		kept        []string
	}{
		{
			name:   "quoted password with spaces",
			value:  `decode {"password":"correct horse battery","user":"alice"}`,
			leaked: []string{"correct", "horse", "battery"},
			kept:   []string{`"password"`, `"user":"alice"`},
		},
		{
			name:   "quoted cookie",
			value:  `request {"Cookie": "sid=abc123; theme=dark", "path":"/rooms"}`,
			leaked: []string{"abc123", "theme=dark"},
			kept:   []string{`"Cookie"`, `"path":"/rooms"`},
		},
		{
			name:   "quoted api key and authorization",
			value:  `{"api_key":"k-123","x-api-key":"k-456","Authorization":"Bearer bearer-secret"}`,
			leaked: []string{"k-123", "k-456", "bearer-secret"},
			kept:   []string{`"api_key"`, `"x-api-key"`, `"Authorization"`},
		},
		{
			name:   "escaped quote inside quoted value",
			value:  `{"password":"pa\"ss word","ok":true}`,
			leaked: []string{"pa\\", "ss word"},
			kept:   []string{`"ok":true`},
		},
		{
			name:   "JSON embedded in a quoted string",
			value:  `body="{\"token\":\"s3c\\\"r3t\",\"ok\":1}"`,
			leaked: []string{"s3c", "r3t"},
			kept:   []string{`\"token\"`, `\"ok\":1`},
		},
		{
			name:   "unquoted value after quoted key",
			value:  `{"secret": 12345, "count": 2}`,
			leaked: []string{"12345"},
			kept:   []string{`"count": 2`},
		},
		{
			name:   "https userinfo",
			value:  "dial https://alice:s3cret@db.example.test/path failed",
			leaked: []string{"alice", "s3cret"},
			kept:   []string{"https://", "@db.example.test/path", "failed"},
		},
		{
			name:   "http userinfo with query",
			value:  "GET http://bob:pw@10.0.0.1:8080/x?y=1",
			leaked: []string{"bob", ":pw", "y=1"},
			kept:   []string{"@10.0.0.1:8080/x?[redacted]"},
		},
		{
			name:   "other scheme userinfo",
			value:  "connect postgres://svc:p%40ss@db.internal:5432/app and redis://:only-pass@cache:6379",
			leaked: []string{"svc", "p%40ss", "only-pass"},
			kept:   []string{"postgres://", "@db.internal:5432/app", "redis://", "@cache:6379"},
		},
		{
			name:   "unescaped at sign in password",
			value:  "amqp://user:p@ss@broker.example.test/vhost",
			leaked: []string{"user", "p@ss", "ss@"},
			kept:   []string{"@broker.example.test/vhost"},
		},
		{
			name:   "email without URL",
			value:  "notify jane@example.test or mailto:joe@example.test",
			leaked: []string{"jane@", "joe@"},
			kept:   []string{"notify [email]", "mailto:[email]"},
		},
		{
			name:   "unquoted assignments and headers",
			value:  "token=private password: hunter2 Cookie: sid=1",
			leaked: []string{"private", "hunter2", "sid=1"},
			kept:   []string{"token=[redacted]", "password:[redacted]", "Cookie: [redacted]"},
		},
	} {
		t.Run(test.name, func(t *testing.T) {
			got := sanitizedExceptionValue(t, test.value)
			for _, secret := range test.leaked {
				if strings.Contains(got, secret) {
					t.Errorf("sanitized value leaked %q: %s", secret, got)
				}
			}
			for _, context := range test.kept {
				if !strings.Contains(got, context) {
					t.Errorf("sanitized value lost %q: %s", context, got)
				}
			}
			if !strings.Contains(got, "[redacted]") && !strings.Contains(got, "[email]") {
				t.Errorf("sanitized value has no redaction marker: %s", got)
			}
		})
	}
}

func TestSanitizePostHogExceptionLeavesOrdinaryEventPropertiesUntouched(t *testing.T) {
	properties := map[string]any{"event": "room.visited", "email": "visible@example.test", "extra": 1}
	got := SanitizePostHogException(properties)
	if !reflect.DeepEqual(got, properties) {
		t.Fatalf("ordinary properties changed: %#v", got)
	}
}
