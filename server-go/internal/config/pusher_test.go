package config

import (
	"encoding/json"
	"math"
	"strings"
	"testing"
	"time"
)

func TestParseDigitString(t *testing.T) {
	tests := []struct {
		name  string
		input string
		want  digitString
		bad   bool
	}{
		{name: "empty", input: "", want: 0},
		{name: "zero", input: "0", want: 0},
		{name: "leading zeroes", input: "0012", want: 12},
		{name: "maximum uint64", input: "18446744073709551615", want: digitString(math.MaxUint64)},
		{name: "overflow saturates", input: "18446744073709551616", want: digitString(math.MaxUint64)},
		{name: "negative", input: "-1", bad: true},
		{name: "plus sign", input: "+1", bad: true},
		{name: "space", input: " 1", bad: true},
		{name: "decimal", input: "1.0", bad: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := parseDigitString(tt.input)
			if tt.bad {
				if err == nil {
					t.Fatalf("parseDigitString(%q) accepted invalid input", tt.input)
				}
				return
			}
			if err != nil || got.(digitString) != tt.want {
				t.Fatalf("parseDigitString(%q) = %v, %v, want %d", tt.input, got, err, tt.want)
			}
		})
	}
}

func TestDigitStringConversionsSaturate(t *testing.T) {
	maxInt := int(^uint(0) >> 1)
	if got := digitString(math.MaxUint64).int(); got != maxInt {
		t.Fatalf("int conversion = %d, want %d", got, maxInt)
	}
	if got := digitString(math.MaxUint64).int64(); got != math.MaxInt64 {
		t.Fatalf("int64 conversion = %d, want %d", got, int64(math.MaxInt64))
	}
	if got := millis(digitString(math.MaxUint64)); got != time.Duration(math.MaxInt64) {
		t.Fatalf("duration conversion = %v, want %v", got, time.Duration(math.MaxInt64))
	}
}

func TestPusherConfigDefaults(t *testing.T) {
	c, err := parse(map[string]string{"SECRET_KEY": "test-secret"})
	if err != nil {
		t.Fatal(err)
	}
	if c.Pusher.ResumeStoreMaxBytes != 0 || c.Pusher.ResumeStoreMaxMessages != 0 {
		t.Fatalf("resume defaults = %d bytes, %d messages", c.Pusher.ResumeStoreMaxBytes, c.Pusher.ResumeStoreMaxMessages)
	}
	if c.Pusher.ViewerBudgetEnabled || c.Pusher.ViewerFullRatePeers != 150 || c.Pusher.ViewerMaxPeers != 400 {
		t.Fatalf("viewer defaults = %+v", c.Pusher)
	}
	if c.Pusher.BatchInterval != 100*time.Millisecond || c.Pusher.BatchEarlyFlush != 0 {
		t.Fatalf("batch defaults = %v interval, %v early flush", c.Pusher.BatchInterval, c.Pusher.BatchEarlyFlush)
	}
	if c.Analytics.FlushInterval != 10*time.Second || c.Analytics.Timeout != 2*time.Second || c.Analytics.MaxQueue != 10000 || c.Analytics.MaxBatch != 1000 {
		t.Fatalf("analytics defaults = %+v", c.Analytics)
	}
	if c.ClientDisconnectRetention != 30*time.Second || c.DrainTimeout != 20*time.Second {
		t.Fatalf("retention/drain defaults = %v/%v", c.ClientDisconnectRetention, c.DrainTimeout)
	}
	if c.Observability.Enabled || c.Observability.SampleRate != 0.1 || c.Observability.Environment != "development" || c.Observability.Release != "unknown" {
		t.Fatalf("observability defaults = %+v", c.Observability)
	}
	if c.PostHog.Active || c.PostHogReplay.Enabled || c.PostHogReplay.SampleRate != 0.1 {
		t.Fatalf("PostHog defaults = %+v, replay=%+v", c.PostHog, c.PostHogReplay)
	}
	if len(c.LocalAdminRoomMetadata) != 0 {
		t.Fatalf("room metadata default = %v, want empty object", c.LocalAdminRoomMetadata)
	}
}

func TestDigitStringConfigAcceptsZeroAndClampsEffectiveMinimum(t *testing.T) {
	c, err := parse(map[string]string{
		"SECRET_KEY":                        "test-secret",
		"PUSHER_RESUME_STORE_MAX_BYTES":     "0",
		"PUSHER_RESUME_STORE_MAX_MESSAGES":  "0",
		"PUSHER_VIEWER_FULL_RATE_PEERS":     "0",
		"PUSHER_VIEWER_MAX_PEERS":           "0",
		"PUSHER_BATCH_INTERVAL_MS":          "0",
		"PUSHER_BATCH_EARLY_FLUSH_MS":       "0",
		"ANALYTICS_FLUSH_INTERVAL_MS":       "0",
		"ANALYTICS_TIMEOUT_MS":              "0",
		"ANALYTICS_MAX_QUEUE_SIZE":          "0",
		"ANALYTICS_MAX_BATCH_SIZE":          "0",
		"CLIENT_DISCONNECTION_RETENTION_MS": "0",
		"DRAIN_TIMEOUT_MS":                  "0",
	})
	if err != nil {
		t.Fatal(err)
	}
	if c.Pusher.BatchInterval != time.Millisecond || c.Pusher.BatchEarlyFlush != 0 {
		t.Fatalf("batch zero handling = %v interval, %v early flush", c.Pusher.BatchInterval, c.Pusher.BatchEarlyFlush)
	}
	if c.Pusher.ResumeStoreMaxBytes != 0 || c.Pusher.ResumeStoreMaxMessages != 0 || c.Pusher.ViewerFullRatePeers != 0 || c.Pusher.ViewerMaxPeers != 0 {
		t.Fatalf("pusher zero values were not preserved: %+v", c.Pusher)
	}
	if c.Analytics.FlushInterval != 0 || c.Analytics.Timeout != 0 || c.Analytics.MaxQueue != 0 || c.Analytics.MaxBatch != 0 || c.ClientDisconnectRetention != 0 || c.DrainTimeout != 0 {
		t.Fatalf("zero values were not preserved: analytics=%+v retention=%v drain=%v", c.Analytics, c.ClientDisconnectRetention, c.DrainTimeout)
	}
}

func TestDigitStringConfigSaturatesAtGoLimits(t *testing.T) {
	tooLarge := "999999999999999999999999999999999999999999999999999999999999999999999999"
	c, err := parse(map[string]string{
		"SECRET_KEY":                       "test-secret",
		"PUSHER_RESUME_STORE_MAX_BYTES":    tooLarge,
		"PUSHER_RESUME_STORE_MAX_MESSAGES": tooLarge,
		"PUSHER_VIEWER_MAX_PEERS":          tooLarge,
		"ANALYTICS_TIMEOUT_MS":             tooLarge,
	})
	if err != nil {
		t.Fatal(err)
	}
	if c.Pusher.ResumeStoreMaxBytes != math.MaxInt64 || c.Pusher.ResumeStoreMaxMessages != int(^uint(0)>>1) || c.Pusher.ViewerMaxPeers != int(^uint(0)>>1) {
		t.Fatalf("integer values did not saturate: %+v", c.Pusher)
	}
	if c.Analytics.Timeout != time.Duration(math.MaxInt64) {
		t.Fatalf("timeout did not saturate: %v", c.Analytics.Timeout)
	}
}

func TestDigitStringConfigRejectsNonDigits(t *testing.T) {
	for _, value := range []string{"-1", "+1", " 1", "1.5", "1e3"} {
		t.Run(value, func(t *testing.T) {
			_, err := parse(map[string]string{"SECRET_KEY": "test-secret", "PUSHER_BATCH_INTERVAL_MS": value})
			if err == nil || !strings.Contains(err.Error(), "PUSHER_BATCH_INTERVAL_MS") {
				t.Fatalf("invalid value %q returned error %v", value, err)
			}
		})
	}
}

func TestPusherConfigBoolForms(t *testing.T) {
	for _, value := range []string{"true", "1"} {
		c, err := parse(map[string]string{"SECRET_KEY": "test-secret", "PUSHER_VIEWER_BUDGET_ENABLED": value, "POSTHOG_REPLAY_ENABLED": value})
		if err != nil || !c.Pusher.ViewerBudgetEnabled || !c.PostHogReplay.Enabled {
			t.Fatalf("true form %q produced viewer=%v replay=%v, error=%v", value, c.Pusher.ViewerBudgetEnabled, c.PostHogReplay.Enabled, err)
		}
	}
	for _, value := range []string{"false", "0", ""} {
		c, err := parse(map[string]string{"SECRET_KEY": "test-secret", "PUSHER_VIEWER_BUDGET_ENABLED": value, "POSTHOG_REPLAY_ENABLED": value})
		if err != nil || c.Pusher.ViewerBudgetEnabled || c.PostHogReplay.Enabled {
			t.Fatalf("false form %q produced viewer=%v replay=%v, error=%v", value, c.Pusher.ViewerBudgetEnabled, c.PostHogReplay.Enabled, err)
		}
	}
	_, err := parse(map[string]string{"SECRET_KEY": "test-secret", "PUSHER_VIEWER_BUDGET_ENABLED": "yes"})
	if err == nil || !strings.Contains(err.Error(), "PUSHER_VIEWER_BUDGET_ENABLED") {
		t.Fatalf("invalid boolean was not reported: %v", err)
	}
}

func TestObservabilityValidationIsNonFatal(t *testing.T) {
	c, err := parse(map[string]string{
		"SECRET_KEY":                  "test-secret",
		"NODE_ENV":                    "production",
		"OBSERVABILITY_ENABLED":       "true",
		"OBSERVABILITY_SAMPLE_RATE":   "1.5",
		"OTEL_EXPORTER_OTLP_ENDPOINT": "https://user:password@example.test/v1?secret=hidden",
	})
	if err != nil {
		t.Fatalf("invalid telemetry settings must not stop startup: %v", err)
	}
	if !c.Observability.Enabled || c.Observability.Active() || c.Observability.Environment != "production" || c.Observability.SampleRate != 0.1 {
		t.Fatalf("rejected observability config = %+v", c.Observability)
	}
	if len(c.Warnings) != 1 || strings.Contains(c.Warnings[0], "password") || strings.Contains(c.Warnings[0], "secret=hidden") {
		t.Fatalf("unsafe or missing warning: %v", c.Warnings)
	}

	c, err = parse(map[string]string{
		"SECRET_KEY":                  "test-secret",
		"OBSERVABILITY_ENABLED":       "1",
		"OBSERVABILITY_SAMPLE_RATE":   "0x1",
		"OBSERVABILITY_ENVIRONMENT":   "staging",
		"OBSERVABILITY_RELEASE":       "build-123",
		"OTEL_EXPORTER_OTLP_ENDPOINT": "https://collector.example.test/",
	})
	if err != nil || c.Observability.Enabled || c.Observability.SampleRate != 1 || c.Observability.Environment != "staging" || c.Observability.Release != "build-123" || c.Observability.OTLPEndpoint != "https://collector.example.test" || len(c.Warnings) != 0 {
		t.Fatalf("valid but disabled observability config = %+v, warnings=%v, error=%v", c.Observability, c.Warnings, err)
	}
}

func TestObservabilityRejectsInvalidRatesAndEndpointsWithoutFailingStartup(t *testing.T) {
	for _, rate := range []string{"NaN", "Infinity", "-Infinity", "1.01", "invalid"} {
		c, err := parse(map[string]string{
			"SECRET_KEY":                "test-secret",
			"OBSERVABILITY_ENABLED":     "true",
			"OBSERVABILITY_SAMPLE_RATE": rate,
		})
		if err != nil || c.Observability.Active() || c.Observability.SampleRate != 0.1 || len(c.Warnings) != 1 {
			t.Errorf("invalid observability rate %q returned config=%+v warnings=%v error=%v", rate, c.Observability, c.Warnings, err)
		}
	}
	for _, endpoint := range []string{
		"ftp://collector.example.test",
		"/relative/path",
		"https://user:password@collector.example.test",
		"https://collector.example.test?token=hidden",
		"https://collector.example.test#fragment",
	} {
		c, err := parse(map[string]string{
			"SECRET_KEY":                  "test-secret",
			"OBSERVABILITY_ENABLED":       "true",
			"OTEL_EXPORTER_OTLP_ENDPOINT": endpoint,
		})
		if err != nil || c.Observability.Active() || len(c.Warnings) != 1 {
			t.Errorf("invalid endpoint %q returned config=%+v warnings=%v error=%v", endpoint, c.Observability, c.Warnings, err)
		}
		if len(c.Warnings) > 0 && (strings.Contains(c.Warnings[0], "hidden") || strings.Contains(c.Warnings[0], "password")) {
			t.Errorf("endpoint warning leaked input: %q", c.Warnings[0])
		}
	}
}

func TestPostHogAndReplayConfiguration(t *testing.T) {
	c, err := parse(map[string]string{
		"SECRET_KEY":                 "test-secret",
		"POSTHOG_API_KEY":            "phc_server_test",
		"POSTHOG_URL":                "https://eu.example.test",
		"POSTHOG_REPLAY_ENABLED":     "true",
		"POSTHOG_REPLAY_SAMPLE_RATE": "0x1",
	})
	if err != nil || !c.PostHog.Active || c.PostHogReplay.SampleRate != 1 || !c.PostHogReplay.Enabled {
		t.Fatalf("valid PostHog config = %+v, replay=%+v, error=%v", c.PostHog, c.PostHogReplay, err)
	}
	for _, value := range []string{"NaN", "Infinity", "-1", "1.01", "invalid"} {
		c, err = parse(map[string]string{"SECRET_KEY": "test-secret", "POSTHOG_REPLAY_SAMPLE_RATE": value})
		if err != nil || c.PostHogReplay.SampleRate != 0.1 {
			t.Errorf("replay rate %q fell back to %v, error=%v", value, c.PostHogReplay.SampleRate, err)
		}
	}
	c, err = parse(map[string]string{"SECRET_KEY": "test-secret", "POSTHOG_API_KEY": "phx_browser_test", "POSTHOG_URL": "https://eu.example.test"})
	if err != nil || c.PostHog.Active || len(c.Warnings) != 1 {
		t.Fatalf("invalid PostHog key should only warn: active=%v warnings=%v error=%v", c.PostHog.Active, c.Warnings, err)
	}
	if strings.Contains(c.Warnings[0], "phx_browser_test") {
		t.Fatalf("PostHog warning leaked the API key: %q", c.Warnings[0])
	}
	for _, tt := range []struct {
		name string
		env  map[string]string
	}{
		{name: "missing URL", env: map[string]string{"POSTHOG_API_KEY": "server-key"}},
		{name: "missing key", env: map[string]string{"POSTHOG_URL": "https://eu.example.test"}},
		{name: "URL credentials", env: map[string]string{"POSTHOG_API_KEY": "server-key", "POSTHOG_URL": "https://user:pass@eu.example.test"}},
		{name: "URL query", env: map[string]string{"POSTHOG_API_KEY": "server-key", "POSTHOG_URL": "https://eu.example.test?token=hidden"}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			env := map[string]string{"SECRET_KEY": "test-secret"}
			for key, value := range tt.env {
				env[key] = value
			}
			c, err := parse(env)
			if err != nil || c.PostHog.Active || len(c.Warnings) != 1 {
				t.Fatalf("invalid PostHog config produced active=%v warnings=%v error=%v", c.PostHog.Active, c.Warnings, err)
			}
			if strings.Contains(c.Warnings[0], "hidden") || strings.Contains(c.Warnings[0], "pass") {
				t.Errorf("PostHog warning leaked endpoint input: %q", c.Warnings[0])
			}
		})
	}
}

func TestLocalAdminRoomMetadataValidation(t *testing.T) {
	blank, err := parse(map[string]string{"SECRET_KEY": "test-secret", "LOCAL_ADMIN_ROOM_METADATA": " \t\n"})
	if err != nil || len(blank.LocalAdminRoomMetadata) != 0 {
		t.Fatalf("blank room metadata should default to an empty object: %v, error=%v", blank.LocalAdminRoomMetadata, err)
	}
	c, err := parse(map[string]string{
		"SECRET_KEY":                "test-secret",
		"LOCAL_ADMIN_ROOM_METADATA": `{"/room":{"enableTutorial":false,"nested":{"x":1}}}`,
	})
	if err != nil || len(c.LocalAdminRoomMetadata) != 1 || string(c.LocalAdminRoomMetadata["/room"]["enableTutorial"]) != "false" || string(c.LocalAdminRoomMetadata["/room"]["nested"]) != `{"x":1}` {
		t.Fatalf("room metadata = %v, error=%v", c.LocalAdminRoomMetadata, err)
	}
	for _, value := range []string{"{", "[]", `{"room":{}}`, `{"/room":null}`, `{"/room?x":{}}`} {
		_, err := parse(map[string]string{"SECRET_KEY": "test-secret", "LOCAL_ADMIN_ROOM_METADATA": value})
		if err == nil || !strings.Contains(err.Error(), "LOCAL_ADMIN_ROOM_METADATA") {
			t.Errorf("invalid metadata %q returned error %v", value, err)
		}
	}
}

func TestServerOnlySettingsDoNotLeakIntoFrontEnv(t *testing.T) {
	c, err := parse(map[string]string{
		"SECRET_KEY":                    "test-secret",
		"OBSERVABILITY_ENABLED":         "true",
		"OBSERVABILITY_SAMPLE_RATE":     "0.5",
		"OTEL_EXPORTER_OTLP_ENDPOINT":   "https://collector.example.test",
		"PUSHER_RESUME_STORE_MAX_BYTES": "123",
		"PUSHER_VIEWER_BUDGET_ENABLED":  "true",
		"POSTHOG_REPLAY_ENABLED":        "true",
		"DRAIN_TIMEOUT_MS":              "1234",
	})
	if err != nil {
		t.Fatal(err)
	}
	encoded, err := json.Marshal(c.FrontEnv)
	if err != nil {
		t.Fatal(err)
	}
	for _, forbidden := range []string{"OBSERVABILITY_", "OTEL_EXPORTER_", "PUSHER_RESUME_", "PUSHER_VIEWER_", "POSTHOG_REPLAY_", "DRAIN_TIMEOUT_MS"} {
		if strings.Contains(string(encoded), forbidden) {
			t.Errorf("server-only key %q leaked into window.env: %s", forbidden, encoded)
		}
	}
}

func TestDigitStringDefaultWhenEnvironmentValueIsEmpty(t *testing.T) {
	c, err := parse(map[string]string{
		"SECRET_KEY":               "test-secret",
		"PUSHER_VIEWER_MAX_PEERS":  "",
		"PUSHER_BATCH_INTERVAL_MS": "",
		"ANALYTICS_TIMEOUT_MS":     "",
	})
	if err != nil || c.Pusher.ViewerMaxPeers != 400 || c.Pusher.BatchInterval != 100*time.Millisecond || c.Analytics.Timeout != 2*time.Second {
		t.Fatalf("empty values did not use defaults: pusher=%+v analytics=%+v error=%v", c.Pusher, c.Analytics, err)
	}
}

func TestJSNumberWhitespaceRateSemantics(t *testing.T) {
	c, err := parse(map[string]string{
		"SECRET_KEY":                 "test-secret",
		"OBSERVABILITY_SAMPLE_RATE":  " ",
		"POSTHOG_REPLAY_SAMPLE_RATE": " ",
	})
	if err != nil || c.Observability.SampleRate != 0 || c.PostHogReplay.SampleRate != 0 {
		t.Fatalf("whitespace JS Number semantics = observability %v, replay %v, error %v", c.Observability.SampleRate, c.PostHogReplay.SampleRate, err)
	}
}
