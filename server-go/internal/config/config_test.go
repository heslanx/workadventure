package config

import (
	"encoding/json"
	"net/netip"
	"os"
	"regexp"
	"strings"
	"testing"
	"time"
)

func TestDefaults(t *testing.T) {
	c, err := parse(map[string]string{"SECRET_KEY": "s"})
	if err != nil {
		t.Fatal(err)
	}
	if c.HTTPPort != 3000 || c.GroupRadius != 48 || c.MinimumDistance != 64 || c.MaxPerGroup != 4 {
		t.Fatalf("unexpected defaults: %+v", c)
	}
	if c.ClientDisconnectRetention != 30*time.Second || c.SocketIdleTimer != 120*time.Second {
		t.Fatalf("unexpected durations: %v %v", c.ClientDisconnectRetention, c.SocketIdleTimer)
	}
	if c.ResumeBufferBudget != 256<<20 {
		t.Fatalf("unexpected resume budget: %d", c.ResumeBufferBudget)
	}
	env := envMap(t, c.FrontEnv)
	if _, ok := env["ADMIN_URL"]; ok {
		t.Fatal("unset optional variables must be left out of window.env")
	}
	if env["ENABLE_CHAT"] != true {
		t.Fatalf("unexpected front env: %v", c.FrontEnv)
	}
	// The front no longer reads NODE_ENV (94fd550008): the server's mode is none of its business.
	if _, ok := env["NODE_ENV"]; ok {
		t.Fatal("NODE_ENV is not sent to the front")
	}
}

// The proxies trusted with X-Forwarded-For are the private ranges unless TRUSTED_PROXIES says otherwise.
func TestTrustedProxies(t *testing.T) {
	c, err := parse(map[string]string{"SECRET_KEY": "s"})
	if err != nil || len(c.TrustedProxies) != 6 || !c.TrustedProxies[3].Contains(netip.MustParseAddr("172.18.0.4")) {
		t.Fatalf("default trusted proxies: %v %v", c.TrustedProxies, err)
	}
	if c, err = parse(map[string]string{"SECRET_KEY": "s", "TRUSTED_PROXIES": "203.0.113.0/24, 2001:db8::/32"}); err != nil || len(c.TrustedProxies) != 2 {
		t.Fatalf("trusted proxies: %v %v", c.TrustedProxies, err)
	}
	if _, err = parse(map[string]string{"SECRET_KEY": "s", "TRUSTED_PROXIES": "10.0.0.1"}); err == nil || !strings.Contains(err.Error(), "TRUSTED_PROXIES") {
		t.Fatalf("a range is expected: %v", err)
	}
}

func TestInvalidValuesAreFatal(t *testing.T) {
	_, err := parse(map[string]string{"SECRET_KEY": "s", "ENABLE_CHAT": "yes", "MAX_PER_GROUP": "-1"})
	if err == nil || !strings.Contains(err.Error(), "ENABLE_CHAT") || !strings.Contains(err.Error(), "MAX_PER_GROUP") {
		t.Fatalf("expected both errors, got %v", err)
	}
	if _, err := parse(map[string]string{}); err == nil {
		t.Fatal("SECRET_KEY is required")
	}
}

func TestPrometheusPortEqualToHTTPPortMeansMainPort(t *testing.T) {
	c, err := parse(map[string]string{"SECRET_KEY": "s", "PROMETHEUS_PORT": "3000"})
	if err != nil || c.PrometheusPort != 0 {
		t.Fatalf("got %v %v", c, err)
	}
}

// Every required key of the front's FrontConfigurationInterface must be in window.env: the front reads it without a
// fallback (PROXIMITY_FILE_TRANSFER_MAX_USERS undefined disabled the proximity file button).
func TestTheFrontEnvHasEveryRequiredKeyOfTheTSInterface(t *testing.T) {
	src, err := os.ReadFile("../../../play/src/common/FrontConfigurationInterface.ts")
	if err != nil {
		t.Skip("no TS interface next to this checkout")
	}
	c, err := parse(map[string]string{"SECRET_KEY": "s"})
	if err != nil {
		t.Fatal(err)
	}
	keys := regexp.MustCompile(`(?m)^    ([A-Z][A-Z0-9_]*): (.*);$`).FindAllSubmatch(src, -1)
	if len(keys) < 50 {
		t.Fatalf("only %d keys read: the interface changed shape", len(keys))
	}
	for _, k := range keys {
		if strings.Contains(string(k[2]), "undefined") {
			continue // may be left out, as the pusher does when unset
		}
		if _, ok := envMap(t, c.FrontEnv)[string(k[1])]; !ok {
			t.Errorf("%s is missing from window.env", k[1])
		}
	}
}

func TestTheJSONBodyLimitReadsLikeTheBytesPackage(t *testing.T) {
	for v, want := range map[string]int64{"": 100 << 20, "100mb": 100 << 20, "1.5GB": 3 << 29, "2048": 2048, "10 kb": 10 << 10} {
		c, err := parse(map[string]string{"SECRET_KEY": "s", "BODY_PARSER_JSON_SIZE_LIMIT": v})
		if err != nil || c.MapStorage.JSONLimit != want {
			t.Errorf("%q: %v %v", v, c, err)
		}
	}
	if _, err := parse(map[string]string{"SECRET_KEY": "s", "BODY_PARSER_JSON_SIZE_LIMIT": "lots"}); err == nil {
		t.Fatal("an unreadable size is refused")
	}
}

// envMap is window.env as the page holds it.
func envMap(t *testing.T, env FrontEnv) map[string]any {
	t.Helper()
	b, err := json.Marshal(env)
	if err != nil {
		t.Fatal(err)
	}
	var m map[string]any
	_ = json.Unmarshal(b, &m)
	return m
}

// The uploader is gone (TS master removed it): the front no longer gets an UPLOADER_URL to call.
func TestTheFrontGetsNoUploaderURL(t *testing.T) {
	b, err := json.Marshal(FrontEnv{})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(b), "UPLOADER_URL") {
		t.Fatalf("the front env still announces an uploader: %s", b)
	}
}

// ONBOARDING_START_DELAY is in window.env, 30 s unless set; ONBOARDING_URL is not (it goes in the map details).
func TestTheOnboardingSettings(t *testing.T) {
	c, err := parse(map[string]string{"SECRET_KEY": "s"})
	if err != nil {
		t.Fatal(err)
	}
	if env := envMap(t, c.FrontEnv); env["ONBOARDING_START_DELAY"] != float64(30) || c.OnboardingURL != "" {
		t.Fatalf("defaults: %v %q", env["ONBOARDING_START_DELAY"], c.OnboardingURL)
	}
	c, err = parse(map[string]string{"SECRET_KEY": "s", "ONBOARDING_START_DELAY": "5", "ONBOARDING_URL": "/onboarding.json"})
	if err != nil {
		t.Fatal(err)
	}
	env := envMap(t, c.FrontEnv)
	if env["ONBOARDING_START_DELAY"] != float64(5) || c.OnboardingURL != "/onboarding.json" {
		t.Fatalf("set: %v %q", env["ONBOARDING_START_DELAY"], c.OnboardingURL)
	}
	if _, ok := env["ONBOARDING_URL"]; ok {
		t.Fatal("ONBOARDING_URL is not a front variable")
	}
}

// ONBOARDING_URL is an AbsoluteOrRelativeUrl: a relative path that does not start with / stops the server.
func TestAnOnboardingURLIsAbsoluteOrFromTheRoot(t *testing.T) {
	for _, v := range []string{"https://cdn.test/onboarding.json", "/onboarding.json", "//cdn.test/o.json", "data:application/json,{}", "http:cdn.test"} {
		if c, err := parse(map[string]string{"SECRET_KEY": "s", "ONBOARDING_URL": v}); err != nil || c.OnboardingURL != v {
			t.Errorf("%q: %v", v, err)
		}
	}
	for _, v := range []string{"tips.json", "./tips.json", "cdn.test/o.json", "https://", "http:"} {
		if _, err := parse(map[string]string{"SECRET_KEY": "s", "ONBOARDING_URL": v}); err == nil || !strings.Contains(err.Error(), "ONBOARDING_URL") {
			t.Errorf("%q: accepted (%v)", v, err)
		}
	}
}

// MATRIX_ADMIN_ACCESS_TOKEN stands in for MATRIX_ADMIN_PASSWORD: either one enables the Matrix chat.
func TestAMatrixAdminAccessTokenEnablesTheChatWithoutAPassword(t *testing.T) {
	matrix := map[string]string{"SECRET_KEY": "s", "MATRIX_PUBLIC_URI": "https://m.test", "MATRIX_API_URI": "http://synapse:8008",
		"MATRIX_ADMIN_USER": "admin", "MATRIX_DOMAIN": "m.test"}
	if c, err := parse(matrix); err != nil || c.MatrixEnabled {
		t.Fatalf("neither a password nor a token: %v %v", err, c.MatrixEnabled)
	}
	matrix["MATRIX_ADMIN_ACCESS_TOKEN"] = "syt_token"
	c, err := parse(matrix)
	if err != nil || !c.MatrixEnabled || c.Matrix.AdminAccessToken != "syt_token" {
		t.Fatalf("a token alone: %v %v %+v", err, c.MatrixEnabled, c.Matrix)
	}
}

// BYPASS_APP, when set, wins over its former name BYPASS_PWA, which is still read alone.
func TestBypassAppFallsBackToBypassPWA(t *testing.T) {
	for _, tc := range []struct {
		environ map[string]string
		want    bool
	}{
		{map[string]string{}, false},
		{map[string]string{"BYPASS_PWA": "true"}, true},
		{map[string]string{"BYPASS_APP": "true"}, true},
		{map[string]string{"BYPASS_APP": "false", "BYPASS_PWA": "true"}, false},
	} {
		tc.environ["SECRET_KEY"] = "s"
		c, err := parse(tc.environ)
		if err != nil || c.BypassApp != tc.want || envMap(t, c.FrontEnv)["BYPASS_APP"] != tc.want {
			t.Fatalf("%v: %v %v", tc.environ, err, c.BypassApp)
		}
	}
}
