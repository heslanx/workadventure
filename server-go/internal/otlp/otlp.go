// Package otlp exports structured logs, the Prometheus metrics, and sampled HTTP request spans as OTLP/HTTP JSON.
// It fails open: a missing route, a full queue, or a failed export is reported through a fallback log handler that
// never feeds back into the exporter, and never reaches the log call or request that produced the data.
package otlp

import (
	"bytes"
	"context"
	cryptorand "crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"math"
	"math/rand/v2"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	dto "github.com/prometheus/client_model/go"

	"github.com/workadventure/workadventure/server-go/internal/config"
)

const (
	batchSize      = 512
	maxQueue       = 2048
	flushInterval  = 5 * time.Second
	metricInterval = time.Minute
	requestTimeout = 5 * time.Second
	scopeName      = "github.com/workadventure/workadventure/server-go"
)

// Config is a resolved export route. An empty Root means the exporter stays off.
type Config struct {
	Root                          string // signal paths /v1/logs, /v1/metrics and /v1/traces are appended
	Authorization                 string // sent only on the PostHog fallback route
	Service, Environment, Release string
	SampleRate                    float64             // share of HTTP requests exported as spans, in [0,1]
	Gatherer                      prometheus.Gatherer // nil exports no metrics
	inactive                      string              // why an enabled configuration has no route
}

// ConfigFrom resolves the route from validated configuration. A custom OTEL_EXPORTER_OTLP_ENDPOINT never receives
// the PostHog token; without one, an active PostHog configuration is the fallback, at POSTHOG_URL/i with its bearer.
func ConfigFrom(o config.Observability, p config.PostHog) Config {
	if !o.Active() {
		return Config{}
	}
	cfg := Config{
		Service: "pusher", Environment: o.Environment, Release: o.Release, SampleRate: o.SampleRate,
		Gatherer: prometheus.DefaultGatherer,
	}
	switch {
	case o.OTLPEndpoint != "":
		cfg.Root = o.OTLPEndpoint
	case p.Active:
		cfg.Root = strings.TrimSuffix(p.URL, "/") + "/i"
		cfg.Authorization = "Bearer " + p.APIKey
	default:
		return Config{inactive: "OTLP export is inactive: observability is enabled without OTEL_EXPORTER_OTLP_ENDPOINT or an active PostHog configuration"}
	}
	return cfg
}

// Exporter queues telemetry without blocking its producers and posts it from one worker goroutine. A nil *Exporter
// is inactive: Handler and Middleware return their argument and Close returns nil.
type Exporter struct {
	cfg      Config
	resource resource
	started  time.Time
	client   *http.Client
	report   *slog.Logger
	logs     queue[logRecord]
	spans    queue[span]
	wake     chan struct{}
	stop     chan struct{}
	stopOnce sync.Once
	done     chan struct{}
	ctx      context.Context
	cancel   context.CancelFunc
	failing  map[string]bool // owned by run
}

// Start starts the exporter, or returns nil when cfg has no route. It never fails: the fallback handler receives
// the inactive reason, export failures, and drop counts, and must not lead back to this exporter.
func Start(cfg Config, fallback slog.Handler) *Exporter {
	if fallback == nil {
		fallback = slog.DiscardHandler
	}
	report := slog.New(fallback)
	if cfg.Root == "" {
		if cfg.inactive != "" {
			report.Warn(cfg.inactive)
		}
		return nil
	}
	ctx, cancel := context.WithCancel(context.Background())
	e := &Exporter{
		cfg: cfg, started: time.Now(), client: &http.Client{Timeout: requestTimeout}, report: report,
		logs: newQueue[logRecord]("logs"), spans: newQueue[span]("traces"),
		wake: make(chan struct{}, 1), stop: make(chan struct{}), done: make(chan struct{}),
		ctx: ctx, cancel: cancel, failing: map[string]bool{},
		resource: resource{Attributes: []keyValue{
			{"service.name", stringValue(cfg.Service)},
			{"service.version", stringValue(cfg.Release)},
			{"deployment.environment.name", stringValue(cfg.Environment)},
		}},
	}
	go e.run()
	return e
}

// Close stops the worker after a final export of every signal, or when ctx ends, whichever comes first.
func (e *Exporter) Close(ctx context.Context) error {
	if e == nil {
		return nil
	}
	e.stopOnce.Do(func() { close(e.stop) })
	select {
	case <-e.done:
		return nil
	case <-ctx.Done():
		e.cancel()
		return ctx.Err()
	}
}

func (e *Exporter) run() {
	defer close(e.done)
	defer e.cancel()
	flush := time.NewTicker(flushInterval)
	defer flush.Stop()
	gather := time.NewTicker(metricInterval)
	defer gather.Stop()
	for {
		select {
		case <-e.wake:
			e.flush()
		case <-flush.C:
			e.flush()
		case <-gather.C:
			e.exportMetrics()
		case <-e.stop:
			e.flush()
			e.exportMetrics()
			return
		}
	}
}

func (e *Exporter) flush() {
	drain(e, &e.logs, func(records []logRecord) any {
		return logsPayload{[]resourceLogs{{e.resource, []scopeLogs{{scope{scopeName}, records}}}}}
	})
	drain(e, &e.spans, func(spans []span) any {
		return tracesPayload{[]resourceSpans{{e.resource, []scopeSpans{{scope{scopeName}, spans}}}}}
	})
}

// queue is one signal's bounded buffer. A full queue drops the new item and counts it.
type queue[T any] struct {
	signal  string
	items   chan T
	dropped atomic.Int64
}

func newQueue[T any](signal string) queue[T] {
	return queue[T]{signal: signal, items: make(chan T, maxQueue)}
}

func (q *queue[T]) push(item T, wake chan<- struct{}) {
	select {
	case q.items <- item:
		if len(q.items) >= batchSize {
			select {
			case wake <- struct{}{}:
			default:
			}
		}
	default:
		q.dropped.Add(1)
	}
}

// drain exports what is queued when it starts, so producers that keep up cannot hold the worker here.
func drain[T any](e *Exporter, q *queue[T], payload func([]T) any) {
	for remaining := len(q.items); remaining > 0; {
		batch := make([]T, 0, min(remaining, batchSize))
		for len(batch) < cap(batch) {
			batch = append(batch, <-q.items)
		}
		remaining -= len(batch)
		e.send(q.signal, payload(batch))
	}
	if n := q.dropped.Swap(0); n > 0 {
		e.report.Warn("OTLP queue full, records dropped", "signal", q.signal, "dropped", n)
	}
}

// send reports a signal's failures once per outage, so a down collector does not flood the fallback log.
func (e *Exporter) send(signal string, payload any) {
	err := e.post(signal, payload)
	switch {
	case err != nil && !e.failing[signal]:
		e.failing[signal] = true
		e.report.Warn("OTLP export failed", "signal", signal, "reason", err.Error())
	case err == nil && e.failing[signal]:
		delete(e.failing, signal)
		e.report.Info("OTLP export recovered", "signal", signal)
	}
}

func (e *Exporter) post(signal string, payload any) error {
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(e.ctx, http.MethodPost, e.cfg.Root+"/v1/"+signal, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	if e.cfg.Authorization != "" {
		req.Header.Set("Authorization", e.cfg.Authorization)
	}
	resp, err := e.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 64<<10))
	if resp.StatusCode/100 != 2 {
		return fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	return nil
}

// Handler forwards every record to next and queues an OTLP copy of it.
func (e *Exporter) Handler(next slog.Handler) slog.Handler {
	if e == nil {
		return next
	}
	return &logHandler{e: e, next: next}
}

type logHandler struct {
	e      *Exporter
	next   slog.Handler
	attrs  []keyValue
	prefix string
}

func (h *logHandler) Enabled(ctx context.Context, level slog.Level) bool {
	return h.next.Enabled(ctx, level)
}

func (h *logHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	all := slices.Clone(h.attrs)
	for _, a := range attrs {
		all = appendAttr(all, h.prefix, a)
	}
	return &logHandler{e: h.e, next: h.next.WithAttrs(attrs), attrs: all, prefix: h.prefix}
}

func (h *logHandler) WithGroup(name string) slog.Handler {
	if name == "" {
		return h
	}
	return &logHandler{e: h.e, next: h.next.WithGroup(name), attrs: h.attrs, prefix: h.prefix + name + "."}
}

func (h *logHandler) Handle(ctx context.Context, r slog.Record) error {
	observed := time.Now()
	at := r.Time
	if at.IsZero() {
		at = observed
	}
	attrs := slices.Clone(h.attrs)
	r.Attrs(func(a slog.Attr) bool { attrs = appendAttr(attrs, h.prefix, a); return true })
	h.e.logs.push(logRecord{
		TimeUnixNano: unixNano(at), ObservedTimeUnixNano: unixNano(observed),
		SeverityNumber: min(max(int(r.Level)+9, 1), 24), SeverityText: r.Level.String(),
		Body: redactedLogString(r.Message), Attributes: attrs,
	}, h.e.wake)
	return h.next.Handle(ctx, r)
}

// appendAttr flattens groups into dotted keys, as the text handler prints them.
func appendAttr(kvs []keyValue, prefix string, a slog.Attr) []keyValue {
	a.Value = a.Value.Resolve()
	if a.Equal(slog.Attr{}) {
		return kvs
	}
	if a.Value.Kind() == slog.KindGroup {
		if a.Key != "" {
			prefix += a.Key + "."
		}
		for _, child := range a.Value.Group() {
			kvs = appendAttr(kvs, prefix, child)
		}
		return kvs
	}
	return append(kvs, keyValue{prefix + a.Key, toAnyValue(a.Value)})
}

func toAnyValue(v slog.Value) anyValue {
	switch v.Kind() {
	case slog.KindString:
		return redactedLogString(v.String())
	case slog.KindInt64:
		return intValue(v.Int64())
	case slog.KindUint64:
		if u := v.Uint64(); u <= math.MaxInt64 {
			return intValue(int64(u))
		}
	case slog.KindFloat64:
		if f := v.Float64(); !math.IsNaN(f) && !math.IsInf(f, 0) {
			return anyValue{DoubleValue: &f}
		}
	case slog.KindBool:
		b := v.Bool()
		return anyValue{BoolValue: &b}
	case slog.KindTime:
		return stringValue(v.Time().Format(time.RFC3339Nano))
	case slog.KindAny:
		// fmt recovers a panicking Error or String method, which must not crash the logging goroutine.
		return redactedLogString(fmt.Sprint(v.Any()))
	}
	return redactedLogString(v.String())
}

// Userinfo cannot contain "/", so an "@" in a path is not mistaken for it.
var urlSecrets = regexp.MustCompile("(?P<scheme>[A-Za-z][A-Za-z0-9+.-]*://)(?:[^\\s\"'<>`/?#]*@)?(?P<hostpath>[^\\s\"'<>`?#]*)(?:[?#][^\\s\"'<>`]*)?")

func redactedLogString(s string) anyValue {
	if strings.Contains(s, "://") {
		s = urlSecrets.ReplaceAllString(s, "${scheme}${hostpath}")
	}
	return stringValue(s)
}

// Middleware records a server span for a sampled share of requests. WebSocket and other upgrades pass through
// untouched: they need the connection's Hijacker, and their span would last the whole session.
func (e *Exporter) Middleware(next http.Handler) http.Handler {
	if e == nil {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		//nolint:gosec // Non-cryptographic random is sufficient for trace sampling.
		if r.Header.Get("Upgrade") != "" || rand.Float64() >= e.cfg.SampleRate {
			next.ServeHTTP(w, r)
			return
		}
		sw := &statusWriter{ResponseWriter: w}
		start := time.Now()
		completed := false
		defer func() {
			status := sw.status
			switch {
			case !completed:
				status = http.StatusInternalServerError
			case status == 0:
				status = http.StatusOK
			}
			e.spans.push(requestSpan(r, start, time.Now(), status), e.wake)
		}()
		next.ServeHTTP(sw, r)
		completed = true
	})
}

func requestSpan(r *http.Request, start, end time.Time, status int) span {
	var traceID [16]byte
	var spanID [8]byte
	_, _ = cryptorand.Read(traceID[:])
	_, _ = cryptorand.Read(spanID[:])
	s := span{
		TraceID: hex.EncodeToString(traceID[:]), SpanID: hex.EncodeToString(spanID[:]),
		Name: r.Method, Kind: spanKindServer, StartTimeUnixNano: unixNano(start), EndTimeUnixNano: unixNano(end),
		Attributes: []keyValue{
			{"http.request.method", stringValue(r.Method)},
			{"url.path", stringValue(r.URL.Path)},
			{"http.response.status_code", intValue(int64(status))},
		},
	}
	// ServeMux records the matched pattern on the request it served: the route, without its ids, names the span.
	if route := r.Pattern; route != "" {
		if _, path, hasMethod := strings.Cut(route, " "); hasMethod {
			route = strings.TrimSpace(path)
		}
		s.Name += " " + route
		s.Attributes = append(s.Attributes, keyValue{"http.route", stringValue(route)})
	}
	if status >= http.StatusInternalServerError {
		s.Status.Code = statusCodeError
	}
	return s
}

// statusWriter remembers the final status. Unwrap keeps http.ResponseController working through it.
type statusWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusWriter) WriteHeader(code int) {
	if w.status == 0 && code >= http.StatusOK {
		w.status = code
	}
	w.ResponseWriter.WriteHeader(code)
}

func (w *statusWriter) Write(b []byte) (int, error) {
	if w.status == 0 {
		w.status = http.StatusOK
	}
	return w.ResponseWriter.Write(b)
}

func (w *statusWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }

func (e *Exporter) exportMetrics() {
	if e.cfg.Gatherer == nil {
		return
	}
	// Gather returns what it could collect alongside the error, so a broken collector does not hide the others.
	families, err := e.cfg.Gatherer.Gather()
	if err != nil {
		e.report.Warn("OTLP metrics gathering failed", "reason", err.Error())
	}
	start, now := unixNano(e.started), unixNano(time.Now())
	metrics := make([]metric, 0, len(families))
	for _, f := range families {
		if m, ok := toMetric(f, start, now); ok {
			metrics = append(metrics, m)
		}
	}
	if len(metrics) == 0 {
		return
	}
	e.send("metrics", metricsPayload{[]resourceMetrics{{e.resource, []scopeMetrics{{scope{scopeName}, metrics}}}}})
}

// toMetric maps one Prometheus family: counters to cumulative monotonic sums, gauges and untyped values to gauges,
// histograms and summaries to their OTLP counterparts. Non-finite values have no JSON form and are left out.
func toMetric(f *dto.MetricFamily, start, now uint64) (metric, bool) {
	m := metric{Name: f.GetName(), Description: f.GetHelp()}
	var numbers []numberPoint
	var histograms []histogramPoint
	var summaries []summaryPoint
	for _, pm := range f.GetMetric() {
		attrs := make([]keyValue, 0, len(pm.GetLabel()))
		for _, l := range pm.GetLabel() {
			attrs = append(attrs, keyValue{l.GetName(), stringValue(l.GetValue())})
		}
		number := func(v float64) {
			if !math.IsNaN(v) && !math.IsInf(v, 0) {
				numbers = append(numbers, numberPoint{attrs, start, now, v})
			}
		}
		switch f.GetType() {
		case dto.MetricType_COUNTER:
			number(pm.GetCounter().GetValue())
		case dto.MetricType_GAUGE:
			number(pm.GetGauge().GetValue())
		case dto.MetricType_UNTYPED:
			number(pm.GetUntyped().GetValue())
		case dto.MetricType_HISTOGRAM:
			histograms = append(histograms, toHistogramPoint(pm.GetHistogram(), attrs, start, now))
		case dto.MetricType_SUMMARY:
			if p, ok := toSummaryPoint(pm.GetSummary(), attrs, start, now); ok {
				summaries = append(summaries, p)
			}
		}
	}
	switch f.GetType() {
	case dto.MetricType_COUNTER:
		m.Sum = &sum{numbers, temporalityCumulative, true}
	case dto.MetricType_GAUGE, dto.MetricType_UNTYPED:
		m.Gauge = &gauge{numbers}
	case dto.MetricType_HISTOGRAM:
		m.Histogram = &histogram{histograms, temporalityCumulative}
	case dto.MetricType_SUMMARY:
		m.Summary = &summary{summaries}
	}
	return m, len(numbers)+len(histograms)+len(summaries) > 0
}

// toHistogramPoint turns Prometheus cumulative buckets into OTLP per-bucket counts, the last one above every bound.
func toHistogramPoint(h *dto.Histogram, attrs []keyValue, start, now uint64) histogramPoint {
	p := histogramPoint{Attributes: attrs, StartTimeUnixNano: start, TimeUnixNano: now, Count: h.GetSampleCount()}
	var below uint64
	for _, b := range h.GetBucket() {
		if math.IsInf(b.GetUpperBound(), 1) {
			continue
		}
		p.ExplicitBounds = append(p.ExplicitBounds, b.GetUpperBound())
		p.BucketCounts = append(p.BucketCounts, strconv.FormatUint(b.GetCumulativeCount()-below, 10))
		below = b.GetCumulativeCount()
	}
	p.BucketCounts = append(p.BucketCounts, strconv.FormatUint(h.GetSampleCount()-below, 10))
	if s := h.GetSampleSum(); !math.IsNaN(s) && !math.IsInf(s, 0) {
		p.Sum = &s
	}
	return p
}

func toSummaryPoint(s *dto.Summary, attrs []keyValue, start, now uint64) (summaryPoint, bool) {
	if math.IsNaN(s.GetSampleSum()) || math.IsInf(s.GetSampleSum(), 0) {
		return summaryPoint{}, false
	}
	p := summaryPoint{Attributes: attrs, StartTimeUnixNano: start, TimeUnixNano: now, Count: s.GetSampleCount(), Sum: s.GetSampleSum()}
	for _, q := range s.GetQuantile() {
		if !math.IsNaN(q.GetValue()) && !math.IsInf(q.GetValue(), 0) {
			p.QuantileValues = append(p.QuantileValues, quantileValue{q.GetQuantile(), q.GetValue()})
		}
	}
	return p, true
}

func unixNano(t time.Time) uint64 { return uint64(t.UnixNano()) }

// The OTLP/HTTP JSON mapping: lowerCamelCase keys, 64-bit integers as decimal strings, enums as numbers, and
// trace and span ids as lowercase hex.
const (
	spanKindServer        = 2
	statusCodeError       = 2
	temporalityCumulative = 2
)

type anyValue struct {
	StringValue *string  `json:"stringValue,omitempty"`
	BoolValue   *bool    `json:"boolValue,omitempty"`
	IntValue    *int64   `json:"intValue,omitempty,string"`
	DoubleValue *float64 `json:"doubleValue,omitempty"`
}

func stringValue(s string) anyValue { return anyValue{StringValue: &s} }
func intValue(i int64) anyValue     { return anyValue{IntValue: &i} }

type keyValue struct {
	Key   string   `json:"key"`
	Value anyValue `json:"value"`
}

type resource struct {
	Attributes []keyValue `json:"attributes"`
}

type scope struct {
	Name string `json:"name"`
}

type logsPayload struct {
	ResourceLogs []resourceLogs `json:"resourceLogs"`
}

type resourceLogs struct {
	Resource  resource    `json:"resource"`
	ScopeLogs []scopeLogs `json:"scopeLogs"`
}

type scopeLogs struct {
	Scope      scope       `json:"scope"`
	LogRecords []logRecord `json:"logRecords"`
}

type logRecord struct {
	TimeUnixNano         uint64     `json:"timeUnixNano,string"`
	ObservedTimeUnixNano uint64     `json:"observedTimeUnixNano,string"`
	SeverityNumber       int        `json:"severityNumber"`
	SeverityText         string     `json:"severityText"`
	Body                 anyValue   `json:"body"`
	Attributes           []keyValue `json:"attributes,omitempty"`
}

type tracesPayload struct {
	ResourceSpans []resourceSpans `json:"resourceSpans"`
}

type resourceSpans struct {
	Resource   resource     `json:"resource"`
	ScopeSpans []scopeSpans `json:"scopeSpans"`
}

type scopeSpans struct {
	Scope scope  `json:"scope"`
	Spans []span `json:"spans"`
}

type span struct {
	TraceID           string     `json:"traceId"`
	SpanID            string     `json:"spanId"`
	Name              string     `json:"name"`
	Kind              int        `json:"kind"`
	StartTimeUnixNano uint64     `json:"startTimeUnixNano,string"`
	EndTimeUnixNano   uint64     `json:"endTimeUnixNano,string"`
	Attributes        []keyValue `json:"attributes"`
	Status            struct {
		Code int `json:"code,omitempty"`
	} `json:"status"`
}

type metricsPayload struct {
	ResourceMetrics []resourceMetrics `json:"resourceMetrics"`
}

type resourceMetrics struct {
	Resource     resource       `json:"resource"`
	ScopeMetrics []scopeMetrics `json:"scopeMetrics"`
}

type scopeMetrics struct {
	Scope   scope    `json:"scope"`
	Metrics []metric `json:"metrics"`
}

type metric struct {
	Name        string     `json:"name"`
	Description string     `json:"description,omitempty"`
	Gauge       *gauge     `json:"gauge,omitempty"`
	Sum         *sum       `json:"sum,omitempty"`
	Histogram   *histogram `json:"histogram,omitempty"`
	Summary     *summary   `json:"summary,omitempty"`
}

type gauge struct {
	DataPoints []numberPoint `json:"dataPoints"`
}

type sum struct {
	DataPoints             []numberPoint `json:"dataPoints"`
	AggregationTemporality int           `json:"aggregationTemporality"`
	IsMonotonic            bool          `json:"isMonotonic"`
}

type histogram struct {
	DataPoints             []histogramPoint `json:"dataPoints"`
	AggregationTemporality int              `json:"aggregationTemporality"`
}

type summary struct {
	DataPoints []summaryPoint `json:"dataPoints"`
}

type numberPoint struct {
	Attributes        []keyValue `json:"attributes,omitempty"`
	StartTimeUnixNano uint64     `json:"startTimeUnixNano,string"`
	TimeUnixNano      uint64     `json:"timeUnixNano,string"`
	AsDouble          float64    `json:"asDouble"`
}

type histogramPoint struct {
	Attributes        []keyValue `json:"attributes,omitempty"`
	StartTimeUnixNano uint64     `json:"startTimeUnixNano,string"`
	TimeUnixNano      uint64     `json:"timeUnixNano,string"`
	Count             uint64     `json:"count,string"`
	Sum               *float64   `json:"sum,omitempty"`
	BucketCounts      []string   `json:"bucketCounts"`
	ExplicitBounds    []float64  `json:"explicitBounds,omitempty"`
}

type summaryPoint struct {
	Attributes        []keyValue      `json:"attributes,omitempty"`
	StartTimeUnixNano uint64          `json:"startTimeUnixNano,string"`
	TimeUnixNano      uint64          `json:"timeUnixNano,string"`
	Count             uint64          `json:"count,string"`
	Sum               float64         `json:"sum"`
	QuantileValues    []quantileValue `json:"quantileValues,omitempty"`
}

type quantileValue struct {
	Quantile float64 `json:"quantile"`
	Value    float64 `json:"value"`
}
