package config

import (
	"encoding/json"
	"fmt"
	"math"
	"math/big"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

type digitString uint64

func parseDigitString(s string) (any, error) {
	if !digits.MatchString(s) {
		return nil, fmt.Errorf("must be a positive integer number, got %q", s)
	}
	if s == "" {
		return digitString(0), nil
	}
	n, err := strconv.ParseUint(s, 10, 64)
	if err != nil {
		return digitString(math.MaxUint64), nil
	}
	return digitString(n), nil
}

func (n digitString) int() int {
	if uint64(n) > uint64(^uint(0)>>1) {
		return int(^uint(0) >> 1)
	}
	return int(n) //nolint:gosec // G115: bounds-checked above
}

func (n digitString) int64() int64 {
	if uint64(n) > uint64(math.MaxInt64) {
		return math.MaxInt64
	}
	return int64(n) //nolint:gosec // G115: bounds-checked above
}

func millis(n digitString) time.Duration {
	maxMillis := uint64(math.MaxInt64 / int64(time.Millisecond))
	if uint64(n) > maxMillis {
		return time.Duration(math.MaxInt64)
	}
	return time.Duration(n) * time.Millisecond //nolint:gosec // G115: bounds-checked above
}

type Pusher struct {
	ResumeStoreMaxBytes    int64
	ResumeStoreMaxMessages int
	ViewerBudgetEnabled    bool
	ViewerFullRatePeers    int
	ViewerMaxPeers         int
	BatchInterval          time.Duration
	BatchEarlyFlush        time.Duration
}

type Observability struct {
	Enabled      bool
	SampleRate   float64
	Environment  string
	Release      string
	OTLPEndpoint string
	Rejected     string
}

func (o Observability) Active() bool { return o.Enabled && o.Rejected == "" }

type PostHog struct {
	APIKey, URL string
	Active      bool
	Rejected    string
}

type PostHogReplay struct {
	Enabled    bool
	SampleRate float64
}

type RoomMetadata map[string]map[string]json.RawMessage

var (
	jsDecimal = regexp.MustCompile(`^[+-]?(?:(?:[0-9]+\.?[0-9]*)|(?:\.[0-9]+))(?:[eE][+-]?[0-9]+)?$`)
	roomPath  = regexp.MustCompile(`^/[^?#]*$`)
)

func jsNumber(s string) (float64, bool) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 0, true
	}
	switch s {
	case "Infinity", "+Infinity":
		return math.Inf(1), true
	case "-Infinity":
		return math.Inf(-1), true
	}
	if strings.ContainsRune(s, '_') {
		return 0, false
	}
	for _, prefix := range []struct {
		text string
		base int
	}{{"0x", 16}, {"0X", 16}, {"0b", 2}, {"0B", 2}, {"0o", 8}, {"0O", 8}} {
		if strings.HasPrefix(s, prefix.text) {
			integer, ok := new(big.Int).SetString(s[len(prefix.text):], prefix.base)
			if !ok {
				return 0, false
			}
			value, _ := new(big.Float).SetInt(integer).Float64()
			return value, true
		}
	}
	if !jsDecimal.MatchString(s) {
		return 0, false
	}
	value, err := strconv.ParseFloat(s, 64)
	return value, err == nil
}

func unitRate(raw string) float64 {
	if raw == "" {
		raw = "0.1"
	}
	value, ok := jsNumber(raw)
	if !ok || math.IsNaN(value) || math.IsInf(value, 0) || value < 0 || value > 1 {
		return 0.1
	}
	return value
}

func httpURL(raw string) (*url.URL, bool) {
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.User != nil ||
		u.RawQuery != "" || u.ForceQuery || strings.Contains(raw, "#") {
		return nil, false
	}
	return u, true
}

func readObservability(v *vars) Observability {
	o := Observability{
		Enabled:     v.ObservabilityEnabled == "true",
		SampleRate:  0.1,
		Environment: firstNonEmpty(v.ObservabilityEnvironment, v.NodeEnv, "development"),
		Release:     firstNonEmpty(v.ObservabilityRelease, "unknown"),
	}
	rateRaw := v.ObservabilitySampleRate
	if rateRaw == "" {
		rateRaw = "0.1"
	}
	rate, ok := jsNumber(rateRaw)
	if !ok || math.IsNaN(rate) || math.IsInf(rate, 0) || rate < 0 || rate > 1 {
		o.Rejected = "OBSERVABILITY_SAMPLE_RATE must be finite and in [0,1]"
		return o
	}
	o.SampleRate = rate
	if raw := v.OTELExporterOTLPEndpoint; raw != "" {
		if _, ok := httpURL(raw); !ok {
			o.Rejected = "OTEL_EXPORTER_OTLP_ENDPOINT must be an HTTP(S) URL without credentials, query, or fragment"
			return o
		}
		o.OTLPEndpoint = strings.TrimSuffix(raw, "/")
	}
	return o
}

func readPostHog(v *vars) PostHog {
	p := PostHog{APIKey: v.PosthogAPIKey, URL: v.PosthogURL}
	if p.APIKey == "" && p.URL == "" {
		return p
	}
	if p.APIKey == "" || p.URL == "" {
		p.Rejected = "POSTHOG_API_KEY and POSTHOG_URL must be set together"
		return p
	}
	if strings.HasPrefix(p.APIKey, "phx_") {
		p.Rejected = "POSTHOG_API_KEY is not a server API key"
		return p
	}
	if _, ok := httpURL(p.URL); !ok {
		p.Rejected = "POSTHOG_URL must be an HTTP(S) URL without credentials, query, or fragment"
		return p
	}
	p.Active = true
	return p
}

func readRoomMetadata(raw string) (RoomMetadata, error) {
	if strings.TrimSpace(raw) == "" {
		return RoomMetadata{}, nil
	}
	var values map[string]json.RawMessage
	if err := json.Unmarshal([]byte(raw), &values); err != nil || values == nil {
		return nil, fmt.Errorf("LOCAL_ADMIN_ROOM_METADATA must be a JSON object")
	}
	result := make(RoomMetadata, len(values))
	for path, rawValue := range values {
		if !roomPath.MatchString(path) {
			return nil, fmt.Errorf("LOCAL_ADMIN_ROOM_METADATA: invalid room path %q", path)
		}
		var metadata map[string]json.RawMessage
		if err := json.Unmarshal(rawValue, &metadata); err != nil || metadata == nil {
			return nil, fmt.Errorf("LOCAL_ADMIN_ROOM_METADATA: metadata for %q must be an object", path)
		}
		result[path] = metadata
	}
	return result, nil
}
