package otlp

import (
	"bufio"
	"bytes"
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/prometheus/client_golang/prometheus"

	"github.com/workadventure/workadventure/server-go/internal/config"
)

type received struct {
	path, authorization, contentType string
	body                             []byte
}

type blocking int

const (
	answer blocking = iota
	holdFirst
	holdAll
)

// collector is an OTLP/HTTP receiver. A held request waits for release (or the client giving up); arrived gets one
// value when the first held request comes in.
type collector struct {
	*httptest.Server
	status  int
	block   blocking
	arrived chan struct{}
	release chan struct{}
	once    sync.Once

	mu       sync.Mutex
	requests []received
}

func newCollector(t *testing.T, status int, block blocking) *collector {
	t.Helper()
	c := &collector{status: status, block: block, arrived: make(chan struct{}, 1), release: make(chan struct{})}
	c.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		c.mu.Lock()
		c.requests = append(c.requests, received{r.URL.Path, r.Header.Get("Authorization"), r.Header.Get("Content-Type"), body})
		first := len(c.requests) == 1
		c.mu.Unlock()
		if c.block == holdAll || (c.block == holdFirst && first) {
			select {
			case c.arrived <- struct{}{}:
			default:
			}
			select {
			case <-c.release:
			case <-r.Context().Done():
			}
		}
		w.WriteHeader(c.status)
	}))
	t.Cleanup(c.Close)
	t.Cleanup(c.unblock)
	return c
}

func (c *collector) unblock() { c.once.Do(func() { close(c.release) }) }

func (c *collector) received(path string) []received {
	c.mu.Lock()
	defer c.mu.Unlock()
	var out []received
	for _, r := range c.requests {
		if r.path == path {
			out = append(out, r)
		}
	}
	return out
}

type fallbackLog struct {
	mu      sync.Mutex
	records []slog.Record
}

func (f *fallbackLog) Enabled(context.Context, slog.Level) bool { return true }
func (f *fallbackLog) WithAttrs([]slog.Attr) slog.Handler       { return f }
func (f *fallbackLog) WithGroup(string) slog.Handler            { return f }
func (f *fallbackLog) Handle(_ context.Context, r slog.Record) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.records = append(f.records, r.Clone())
	return nil
}

// find returns the attributes of the first record whose message contains text.
func (f *fallbackLog) find(text string) (map[string]string, bool) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, r := range f.records {
		if strings.Contains(r.Message, text) {
			attrs := map[string]string{}
			r.Attrs(func(a slog.Attr) bool { attrs[a.Key] = a.Value.String(); return true })
			return attrs, true
		}
	}
	return nil, false
}

func testConfig(root string) Config {
	return Config{Root: root, Service: "pusher", Environment: "test", Release: "1.2.3", SampleRate: 1}
}

func closeWithin(t *testing.T, e *Exporter, d time.Duration) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), d)
	defer cancel()
	if err := e.Close(ctx); err != nil {
		t.Fatalf("Close: %v", err)
	}
}

// OTLP/HTTP JSON documents, written from the OTLP protobuf JSON mapping rather than from the exporter's types.
type docAny struct {
	StringValue *string  `json:"stringValue"`
	BoolValue   *bool    `json:"boolValue"`
	IntValue    *string  `json:"intValue"`
	DoubleValue *float64 `json:"doubleValue"`
}

type docKV struct {
	Key   string `json:"key"`
	Value docAny `json:"value"`
}

type docResource struct {
	Attributes []docKV `json:"attributes"`
}

type docScope struct {
	Name    string `json:"name"`
	Version string `json:"version"`
}

type logsDoc struct {
	ResourceLogs []struct {
		Resource  docResource `json:"resource"`
		ScopeLogs []struct {
			Scope      docScope `json:"scope"`
			LogRecords []struct {
				TimeUnixNano         string  `json:"timeUnixNano"`
				ObservedTimeUnixNano string  `json:"observedTimeUnixNano"`
				SeverityNumber       int     `json:"severityNumber"`
				SeverityText         string  `json:"severityText"`
				Body                 docAny  `json:"body"`
				Attributes           []docKV `json:"attributes"`
			} `json:"logRecords"`
		} `json:"scopeLogs"`
	} `json:"resourceLogs"`
}

type docNumber struct {
	Attributes        []docKV  `json:"attributes"`
	StartTimeUnixNano string   `json:"startTimeUnixNano"`
	TimeUnixNano      string   `json:"timeUnixNano"`
	AsDouble          *float64 `json:"asDouble"`
}

type metricDoc struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	Unit        string `json:"unit"`
	Gauge       *struct {
		DataPoints []docNumber `json:"dataPoints"`
	} `json:"gauge"`
	Sum *struct {
		DataPoints             []docNumber `json:"dataPoints"`
		AggregationTemporality int         `json:"aggregationTemporality"`
		IsMonotonic            bool        `json:"isMonotonic"`
	} `json:"sum"`
	Histogram *struct {
		DataPoints []struct {
			Attributes        []docKV   `json:"attributes"`
			StartTimeUnixNano string    `json:"startTimeUnixNano"`
			TimeUnixNano      string    `json:"timeUnixNano"`
			Count             string    `json:"count"`
			Sum               *float64  `json:"sum"`
			BucketCounts      []string  `json:"bucketCounts"`
			ExplicitBounds    []float64 `json:"explicitBounds"`
		} `json:"dataPoints"`
		AggregationTemporality int `json:"aggregationTemporality"`
	} `json:"histogram"`
	Summary *struct {
		DataPoints []struct {
			Attributes        []docKV `json:"attributes"`
			StartTimeUnixNano string  `json:"startTimeUnixNano"`
			TimeUnixNano      string  `json:"timeUnixNano"`
			Count             string  `json:"count"`
			Sum               float64 `json:"sum"`
			QuantileValues    []struct {
				Quantile float64 `json:"quantile"`
				Value    float64 `json:"value"`
			} `json:"quantileValues"`
		} `json:"dataPoints"`
	} `json:"summary"`
}

type metricsDoc struct {
	ResourceMetrics []struct {
		Resource     docResource `json:"resource"`
		ScopeMetrics []struct {
			Scope   docScope    `json:"scope"`
			Metrics []metricDoc `json:"metrics"`
		} `json:"scopeMetrics"`
	} `json:"resourceMetrics"`
}

type spanDoc struct {
	TraceID           string  `json:"traceId"`
	SpanID            string  `json:"spanId"`
	Name              string  `json:"name"`
	Kind              int     `json:"kind"`
	StartTimeUnixNano string  `json:"startTimeUnixNano"`
	EndTimeUnixNano   string  `json:"endTimeUnixNano"`
	Attributes        []docKV `json:"attributes"`
	Status            struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"status"`
}

type tracesDoc struct {
	ResourceSpans []struct {
		Resource   docResource `json:"resource"`
		ScopeSpans []struct {
			Scope docScope  `json:"scope"`
			Spans []spanDoc `json:"spans"`
		} `json:"scopeSpans"`
	} `json:"resourceSpans"`
}

// otlpKeys is every JSON key the OTLP mapping allows in the documents above, spelled exactly; encoding/json matches
// field names case-insensitively, so decoding alone would accept "TraceID" or "traceID".
var otlpKeys = map[string]bool{}

func init() {
	for _, k := range strings.Fields(`resourceLogs resourceMetrics resourceSpans resource attributes key value
		stringValue boolValue intValue doubleValue scopeLogs scopeMetrics scopeSpans scope name version logRecords
		timeUnixNano observedTimeUnixNano severityNumber severityText body metrics description unit gauge sum histogram
		summary dataPoints aggregationTemporality isMonotonic startTimeUnixNano asDouble count bucketCounts
		explicitBounds quantileValues quantile spans traceId spanId kind endTimeUnixNano status code message`) {
		otlpKeys[k] = true
	}
}

func decodeOTLP(t *testing.T, r received, into any) {
	t.Helper()
	if r.contentType != "application/json" {
		t.Fatalf("%s Content-Type = %q, want application/json", r.path, r.contentType)
	}
	var generic any
	if err := json.Unmarshal(r.body, &generic); err != nil {
		t.Fatalf("%s body is not JSON: %v\n%s", r.path, err, r.body)
	}
	var walk func(any)
	walk = func(v any) {
		switch v := v.(type) {
		case map[string]any:
			for k, child := range v {
				if !otlpKeys[k] {
					t.Fatalf("%s has non-OTLP key %q\n%s", r.path, k, r.body)
				}
				walk(child)
			}
		case []any:
			for _, child := range v {
				walk(child)
			}
		}
	}
	walk(generic)
	dec := json.NewDecoder(bytes.NewReader(r.body))
	dec.DisallowUnknownFields()
	if err := dec.Decode(into); err != nil {
		t.Fatalf("%s body does not match the OTLP JSON shape: %v\n%s", r.path, err, r.body)
	}
}

func attrs(kvs []docKV) map[string]docAny {
	out := make(map[string]docAny, len(kvs))
	for _, kv := range kvs {
		out[kv.Key] = kv.Value
	}
	return out
}

func str(v docAny) string {
	if v.StringValue == nil {
		return "<not a string>"
	}
	return *v.StringValue
}

func checkResource(t *testing.T, r docResource) {
	t.Helper()
	a := attrs(r.Attributes)
	if str(a["service.name"]) != "pusher" || str(a["service.version"]) != "1.2.3" || str(a["deployment.environment.name"]) != "test" {
		t.Fatalf("docResource attributes = %+v", r.Attributes)
	}
}

func TestConfigFromRoutesCustomEndpointWithoutTokenAndPostHogWithBearer(t *testing.T) {
	enabled := config.Observability{Enabled: true, SampleRate: 0.25, Environment: "prod", Release: "r1"}
	custom := enabled
	custom.OTLPEndpoint = "https://collector.example/otlp"
	posthog := config.PostHog{APIKey: "phc_secret", URL: "https://eu.i.posthog.com/", Active: true}
	rejected := enabled
	rejected.Rejected = "OBSERVABILITY_SAMPLE_RATE must be finite and in [0,1]"

	for _, tc := range []struct {
		name       string
		o          config.Observability
		p          config.PostHog
		root, auth string
	}{
		{"custom endpoint never receives the PostHog token", custom, posthog, "https://collector.example/otlp", ""},
		{"PostHog fallback strips one slash, adds /i and the bearer", enabled, posthog, "https://eu.i.posthog.com/i", "Bearer phc_secret"},
		{"disabled observability exports nothing", config.Observability{OTLPEndpoint: "https://collector.example"}, posthog, "", ""},
		{"rejected observability exports nothing", rejected, posthog, "", ""},
		{"enabled without a route exports nothing", enabled, config.PostHog{}, "", ""},
		{"inactive PostHog is no fallback", enabled, config.PostHog{APIKey: "phx_bad", URL: "https://x", Rejected: "bad"}, "", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			cfg := ConfigFrom(tc.o, tc.p)
			if cfg.Root != tc.root || cfg.Authorization != tc.auth {
				t.Fatalf("root, auth = %q, %q; want %q, %q", cfg.Root, cfg.Authorization, tc.root, tc.auth)
			}
			if tc.root != "" && (cfg.SampleRate != 0.25 || cfg.Environment != "prod" || cfg.Release != "r1" || cfg.Gatherer == nil) {
				t.Fatalf("active config lost observability settings: %+v", cfg)
			}
		})
	}
}

func TestStartWithoutRouteIsInactiveAndOnlyWarns(t *testing.T) {
	fallback := &fallbackLog{}
	e := Start(ConfigFrom(config.Observability{Enabled: true, SampleRate: 1}, config.PostHog{}), fallback)
	if e != nil {
		t.Fatal("Start without an OTLP route returned an exporter")
	}
	if _, ok := fallback.find("OTLP"); !ok {
		t.Fatal("enabled observability without a route was not reported")
	}

	quiet := &fallbackLog{}
	if Start(ConfigFrom(config.Observability{}, config.PostHog{}), quiet) != nil || len(quiet.records) != 0 {
		t.Fatal("disabled observability started an exporter or warned")
	}

	next := &fallbackLog{}
	slog.New(e.Handler(next)).Info("still logged")
	if _, ok := next.find("still logged"); !ok {
		t.Fatal("an inactive exporter's handler dropped the record")
	}
	served := false
	rec := httptest.NewRecorder()
	e.Middleware(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { served = true })).ServeHTTP(rec, httptest.NewRequest("GET", "/", nil))
	if !served {
		t.Fatal("an inactive exporter's middleware did not serve the request")
	}
	if err := e.Close(context.Background()); err != nil {
		t.Fatalf("Close on an inactive exporter: %v", err)
	}
}

func TestLogsExportAsOTLPJSONToCustomEndpointWithoutAuthorization(t *testing.T) {
	c := newCollector(t, http.StatusOK, answer)
	next := &fallbackLog{}
	e := Start(testConfig(c.URL+"/base"), &fallbackLog{})
	logger := slog.New(e.Handler(next))
	logger.With("component", "ws").WithGroup("req").Info("hello", "n", 3, "ok", true, "ratio", 0.5)
	logger.Error("boom", "error", errors.New("disk full"))
	closeWithin(t, e, 5*time.Second)

	if _, ok := next.find("hello"); !ok {
		t.Fatal("the wrapped handler did not receive the record")
	}
	reqs := c.received("/base/v1/logs")
	if len(reqs) != 1 {
		t.Fatalf("got %d /base/v1/logs requests, want 1 (all: %+v)", len(reqs), c.requests)
	}
	if reqs[0].authorization != "" {
		t.Fatalf("custom endpoint received Authorization %q", reqs[0].authorization)
	}
	var doc logsDoc
	decodeOTLP(t, reqs[0], &doc)
	if len(doc.ResourceLogs) != 1 || len(doc.ResourceLogs[0].ScopeLogs) != 1 {
		t.Fatalf("unexpected logs envelope: %s", reqs[0].body)
	}
	checkResource(t, doc.ResourceLogs[0].Resource)
	records := doc.ResourceLogs[0].ScopeLogs[0].LogRecords
	if len(records) != 2 {
		t.Fatalf("got %d log records, want 2", len(records))
	}
	info, failure := records[0], records[1]
	if str(info.Body) != "hello" || info.SeverityNumber != 9 || info.SeverityText != "INFO" || info.TimeUnixNano == "" {
		t.Fatalf("info record = %+v", info)
	}
	a := attrs(info.Attributes)
	if str(a["component"]) != "ws" || a["req.n"].IntValue == nil || *a["req.n"].IntValue != "3" ||
		a["req.ok"].BoolValue == nil || !*a["req.ok"].BoolValue || a["req.ratio"].DoubleValue == nil || *a["req.ratio"].DoubleValue != 0.5 {
		t.Fatalf("info attributes = %+v", info.Attributes)
	}
	if str(failure.Body) != "boom" || failure.SeverityNumber != 17 || str(attrs(failure.Attributes)["error"]) != "disk full" {
		t.Fatalf("error record = %+v", failure)
	}
}

func TestPostHogFallbackExportsUnderSlashIWithBearer(t *testing.T) {
	c := newCollector(t, http.StatusOK, answer)
	cfg := ConfigFrom(config.Observability{Enabled: true, SampleRate: 1, Environment: "test", Release: "1.2.3"},
		config.PostHog{APIKey: "phc_token", URL: c.URL + "/", Active: true})
	reg := prometheus.NewRegistry()
	reg.MustRegister(prometheus.NewGauge(prometheus.GaugeOpts{Name: "test_up", Help: "up"}))
	cfg.Gatherer = reg
	e := Start(cfg, &fallbackLog{})
	slog.New(e.Handler(&fallbackLog{})).Warn("via posthog")
	closeWithin(t, e, 5*time.Second)

	if m := c.received("/i/v1/metrics"); len(m) != 1 || m[0].authorization != "Bearer phc_token" {
		t.Fatalf("/i/v1/metrics requests = %+v", m)
	}
	reqs := c.received("/i/v1/logs")
	if len(reqs) != 1 || reqs[0].authorization != "Bearer phc_token" {
		t.Fatalf("/i/v1/logs requests = %+v", c.requests)
	}
	var doc logsDoc
	decodeOTLP(t, reqs[0], &doc)
	if r := doc.ResourceLogs[0].ScopeLogs[0].LogRecords[0]; str(r.Body) != "via posthog" || r.SeverityNumber != 13 {
		t.Fatalf("fallback log record = %+v", r)
	}
}

func TestPostHogFallbackRedactsURLCredentialsFromLogBodyAndAttributes(t *testing.T) {
	c := newCollector(t, http.StatusOK, answer)
	cfg := ConfigFrom(config.Observability{Enabled: true, SampleRate: 1},
		config.PostHog{APIKey: "phc_test_key", URL: c.URL, Active: true})
	e := Start(cfg, &fallbackLog{})
	unsafeURL := "https://alice:s3cr3t@templates.example/t.json?token=abc#frag"
	slog.New(e.Handler(&fallbackLog{})).With("cfg", unsafeURL).Error("fetch failed: "+unsafeURL+" (retrying)",
		"template", unsafeURL,
		"error", fmt.Errorf("Get %q: dial tcp: refused", unsafeURL),
		slog.Group("req", "url", unsafeURL),
		"handle", "https://chat.example/users/@me",
		"route", "/api/rooms?id=7")
	closeWithin(t, e, 5*time.Second)

	reqs := c.received("/i/v1/logs")
	if len(reqs) != 1 {
		t.Fatal("PostHog did not receive exactly one log record")
	}
	for _, secret := range []string{"alice", "s3cr3t", "token=abc", "frag"} {
		if strings.Contains(string(reqs[0].body), secret) {
			t.Fatal("PostHog log payload contained URL credentials")
		}
	}
	var doc logsDoc
	decodeOTLP(t, reqs[0], &doc)
	record := doc.ResourceLogs[0].ScopeLogs[0].LogRecords[0]
	want := "https://templates.example/t.json"
	got := attrs(record.Attributes)
	if str(record.Body) != "fetch failed: "+want+" (retrying)" ||
		str(got["cfg"]) != want || str(got["template"]) != want || str(got["req.url"]) != want ||
		str(got["error"]) != `Get "`+want+`": dial tcp: refused` {
		t.Fatal("PostHog did not receive redacted log body and attributes with their surrounding text")
	}
	if str(got["handle"]) != "https://chat.example/users/@me" || str(got["route"]) != "/api/rooms?id=7" {
		t.Fatal("PostHog log redaction altered a path or route that carries no URL credentials")
	}
}

func TestMetricsExportThePrometheusSnapshot(t *testing.T) {
	c := newCollector(t, http.StatusOK, answer)
	reg := prometheus.NewRegistry()
	counter := prometheus.NewCounter(prometheus.CounterOpts{Name: "test_events_total", Help: "events"})
	gauge := prometheus.NewGaugeVec(prometheus.GaugeOpts{Name: "test_clients", Help: "clients"}, []string{"room"})
	histogram := prometheus.NewHistogram(prometheus.HistogramOpts{Name: "test_latency_seconds", Help: "latency", Buckets: []float64{0.1, 1}})
	summary := prometheus.NewSummary(prometheus.SummaryOpts{Name: "test_size_bytes", Help: "size"})
	reg.MustRegister(counter, gauge, histogram, summary)
	counter.Add(2)
	gauge.WithLabelValues("lobby").Set(1.5)
	histogram.Observe(0.05)
	histogram.Observe(0.5)
	histogram.Observe(5)
	summary.Observe(10)

	cfg := testConfig(c.URL)
	cfg.Gatherer = reg
	e := Start(cfg, &fallbackLog{})
	closeWithin(t, e, 5*time.Second)

	reqs := c.received("/v1/metrics")
	if len(reqs) != 1 {
		t.Fatalf("got %d /v1/metrics requests, want 1", len(reqs))
	}
	var doc metricsDoc
	decodeOTLP(t, reqs[0], &doc)
	checkResource(t, doc.ResourceMetrics[0].Resource)
	byName := map[string]metricDoc{}
	for _, m := range doc.ResourceMetrics[0].ScopeMetrics[0].Metrics {
		byName[m.Name] = m
	}
	if m := byName["test_events_total"]; m.Sum == nil || !m.Sum.IsMonotonic || m.Sum.AggregationTemporality != 2 ||
		len(m.Sum.DataPoints) != 1 || *m.Sum.DataPoints[0].AsDouble != 2 || m.Description != "events" {
		t.Fatalf("counter = %+v", m)
	}
	if m := byName["test_clients"]; m.Gauge == nil || len(m.Gauge.DataPoints) != 1 ||
		*m.Gauge.DataPoints[0].AsDouble != 1.5 || str(attrs(m.Gauge.DataPoints[0].Attributes)["room"]) != "lobby" {
		t.Fatalf("gauge = %+v", m)
	}
	h := byName["test_latency_seconds"].Histogram
	if h == nil || h.AggregationTemporality != 2 || len(h.DataPoints) != 1 {
		t.Fatalf("histogram = %+v", byName["test_latency_seconds"])
	}
	if p := h.DataPoints[0]; p.Count != "3" || p.Sum == nil || math.Abs(*p.Sum-5.55) > 1e-9 || fmt.Sprint(p.ExplicitBounds) != "[0.1 1]" ||
		fmt.Sprint(p.BucketCounts) != "[1 1 1]" {
		t.Fatalf("histogram point = %+v", p)
	}
	if s := byName["test_size_bytes"].Summary; s == nil || len(s.DataPoints) != 1 || s.DataPoints[0].Count != "1" || s.DataPoints[0].Sum != 10 {
		t.Fatalf("summary = %+v", byName["test_size_bytes"])
	}
}

func TestMiddlewareExportsSampledSpanAndPassesWebSocketUpgradeThrough(t *testing.T) {
	c := newCollector(t, http.StatusOK, answer)
	e := Start(testConfig(c.URL), &fallbackLog{})
	hijackable := make(chan bool, 1)
	mux := http.NewServeMux()
	mux.HandleFunc("GET /rooms/{id}", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusCreated) })
	mux.HandleFunc("GET /ws", func(w http.ResponseWriter, _ *http.Request) {
		hj, ok := w.(http.Hijacker)
		hijackable <- ok
		if !ok {
			http.Error(w, "no hijacker", http.StatusInternalServerError)
			return
		}
		conn, buf, err := hj.Hijack()
		if err != nil {
			return
		}
		defer func() { _ = conn.Close() }()
		_, _ = buf.WriteString("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n")
		_ = buf.Flush()
	})
	srv := httptest.NewServer(e.Middleware(mux))
	defer srv.Close()

	resp, err := http.Get(srv.URL + "/rooms/lobby?token=secret")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("status = %d, want 201", resp.StatusCode)
	}

	conn, err := net.Dial("tcp", srv.Listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close() }()
	if _, err := fmt.Fprintf(conn, "GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n"); err != nil {
		t.Fatal(err)
	}
	upgrade, err := http.ReadResponse(bufio.NewReader(conn), nil)
	if err != nil {
		t.Fatal(err)
	}
	_ = upgrade.Body.Close()
	if !<-hijackable || upgrade.StatusCode != http.StatusSwitchingProtocols {
		t.Fatalf("WebSocket upgrade lost the Hijacker: status %d", upgrade.StatusCode)
	}
	closeWithin(t, e, 5*time.Second)

	reqs := c.received("/v1/traces")
	if len(reqs) != 1 {
		t.Fatalf("got %d /v1/traces requests, want 1", len(reqs))
	}
	if bytes.Contains(reqs[0].body, []byte("secret")) {
		t.Fatalf("span leaked the query string: %s", reqs[0].body)
	}
	var doc tracesDoc
	decodeOTLP(t, reqs[0], &doc)
	checkResource(t, doc.ResourceSpans[0].Resource)
	spans := doc.ResourceSpans[0].ScopeSpans[0].Spans
	if len(spans) != 1 {
		t.Fatalf("got %d spans, want only the plain request's (upgrade excluded): %s", len(spans), reqs[0].body)
	}
	s := spans[0]
	if s.Name != "GET /rooms/{id}" || s.Kind != 2 || s.Status.Code != 0 {
		t.Fatalf("span = %+v", s)
	}
	if id, err := hex.DecodeString(s.TraceID); err != nil || len(id) != 16 || bytes.Equal(id, make([]byte, 16)) {
		t.Fatalf("traceId = %q", s.TraceID)
	}
	if id, err := hex.DecodeString(s.SpanID); err != nil || len(id) != 8 || bytes.Equal(id, make([]byte, 8)) {
		t.Fatalf("spanId = %q", s.SpanID)
	}
	start, errStart := strconv.ParseInt(s.StartTimeUnixNano, 10, 64)
	end, errEnd := strconv.ParseInt(s.EndTimeUnixNano, 10, 64)
	if errStart != nil || errEnd != nil || start <= 0 || end < start {
		t.Fatalf("span times = %s..%s", s.StartTimeUnixNano, s.EndTimeUnixNano)
	}
	a := attrs(s.Attributes)
	if str(a["http.request.method"]) != "GET" || str(a["url.path"]) != "/rooms/lobby" || str(a["http.route"]) != "/rooms/{id}" ||
		a["http.response.status_code"].IntValue == nil || *a["http.response.status_code"].IntValue != "201" {
		t.Fatalf("span attributes = %+v", s.Attributes)
	}
}

func TestMiddlewareMarksServerErrorsAndSkipsUnsampledRequests(t *testing.T) {
	failing := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusBadGateway) })

	c := newCollector(t, http.StatusOK, answer)
	e := Start(testConfig(c.URL), &fallbackLog{})
	e.Middleware(failing).ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("POST", "/anonymLogin", nil))
	closeWithin(t, e, 5*time.Second)
	reqs := c.received("/v1/traces")
	if len(reqs) != 1 {
		t.Fatalf("got %d /v1/traces requests, want 1", len(reqs))
	}
	var doc tracesDoc
	decodeOTLP(t, reqs[0], &doc)
	if s := doc.ResourceSpans[0].ScopeSpans[0].Spans[0]; s.Name != "POST" || s.Status.Code != 2 {
		t.Fatalf("5xx span = %+v", s)
	}

	unsampled := newCollector(t, http.StatusOK, answer)
	cfg := testConfig(unsampled.URL)
	cfg.SampleRate = 0
	e = Start(cfg, &fallbackLog{})
	rec := httptest.NewRecorder()
	for range 50 {
		e.Middleware(failing).ServeHTTP(rec, httptest.NewRequest("GET", "/ping", nil))
	}
	closeWithin(t, e, 5*time.Second)
	if rec.Code != http.StatusBadGateway {
		t.Fatalf("unsampled request status = %d", rec.Code)
	}
	if got := unsampled.received("/v1/traces"); len(got) != 0 {
		t.Fatalf("sample rate 0 exported spans: %s", got[0].body)
	}
}

func TestQueueIsBoundedAndHandlersNeverWaitForTheCollector(t *testing.T) {
	c := newCollector(t, http.StatusOK, holdFirst)
	fallback := &fallbackLog{}
	e := Start(testConfig(c.URL), fallback)
	logger := slog.New(e.Handler(slog.NewTextHandler(io.Discard, nil)))
	for i := range batchSize {
		logger.Info("first batch", "i", i)
	}
	select {
	case <-c.arrived:
	case <-time.After(5 * time.Second):
		t.Fatal("a full batch did not start an export")
	}

	const overflow = 10
	logged := make(chan struct{})
	go func() {
		for i := range maxQueue + overflow {
			logger.Info("while blocked", "i", i)
		}
		close(logged)
	}()
	select {
	case <-logged:
	case <-time.After(5 * time.Second):
		t.Fatal("logging waited for a blocked collector")
	}
	c.unblock()
	closeWithin(t, e, 10*time.Second)

	total := 0
	for _, r := range c.received("/v1/logs") {
		var doc logsDoc
		decodeOTLP(t, r, &doc)
		total += len(doc.ResourceLogs[0].ScopeLogs[0].LogRecords)
	}
	if total != batchSize+maxQueue {
		t.Fatalf("exported %d records, want %d (first batch + full queue)", total, batchSize+maxQueue)
	}
	report, ok := fallback.find("dropped")
	if !ok || report["dropped"] != fmt.Sprint(overflow) || report["signal"] != "logs" {
		t.Fatalf("drop report = %v, %v", report, ok)
	}
}

func TestCloseIsBoundedByContextWhenTheCollectorHangs(t *testing.T) {
	c := newCollector(t, http.StatusOK, holdAll)
	e := Start(testConfig(c.URL), &fallbackLog{})
	slog.New(e.Handler(slog.NewTextHandler(io.Discard, nil))).Info("stuck")
	rec := httptest.NewRecorder()
	e.Middleware(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) })).
		ServeHTTP(rec, httptest.NewRequest("GET", "/ready", nil))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d", rec.Code)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()
	started := time.Now()
	err := e.Close(ctx)
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("Close = %v, want the caller's deadline", err)
	}
	if elapsed := time.Since(started); elapsed > 2*time.Second {
		t.Fatalf("Close took %v past a 100ms deadline", elapsed)
	}
	if err := e.Close(context.Background()); err != nil {
		t.Fatalf("second Close = %v", err)
	}
}

func TestExportFailureStaysInTheFallbackLog(t *testing.T) {
	c := newCollector(t, http.StatusServiceUnavailable, answer)
	fallback := &fallbackLog{}
	next := &fallbackLog{}
	e := Start(testConfig(c.URL), fallback)
	logger := slog.New(e.Handler(next))
	logger.Info("served anyway")
	rec := httptest.NewRecorder()
	e.Middleware(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { _, _ = io.WriteString(w, "ok") })).
		ServeHTTP(rec, httptest.NewRequest("GET", "/ping", nil))
	closeWithin(t, e, 5*time.Second)

	if rec.Code != http.StatusOK || rec.Body.String() != "ok" {
		t.Fatalf("request failed with the exporter: %d %q", rec.Code, rec.Body.String())
	}
	if _, ok := next.find("served anyway"); !ok {
		t.Fatal("the wrapped handler missed the record")
	}
	report, ok := fallback.find("OTLP export failed")
	if !ok || report["signal"] == "" || !strings.Contains(report["reason"], "503") {
		t.Fatalf("export failure report = %v, %v", report, ok)
	}
	for _, r := range c.received("/v1/logs") {
		if bytes.Contains(r.body, []byte("OTLP export failed")) {
			t.Fatal("an export failure report was exported over OTLP")
		}
	}
}
