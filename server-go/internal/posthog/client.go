package posthog

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"reflect"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
	"weak"

	"github.com/google/uuid"
)

const (
	flushAt        = 20
	flushInterval  = 10 * time.Second
	requestTimeout = 3 * time.Second
	maxQueue       = 1000
	maxSeen        = 4096
)

type Config struct {
	Active                        bool
	APIKey, URL                   string
	Service, Environment, Release string
}

type Capturer struct {
	cfg      Config
	endpoint string
	modeV1   bool
	client   *http.Client
	ctx      context.Context
	cancel   context.CancelFunc
	wake     chan struct{}
	done     chan struct{}

	mu        sync.Mutex
	events    []captureEvent
	seen      map[errorIdentity]struct{}
	seenOrder []errorIdentity
	closed    bool
}

type captureEvent struct {
	DistinctID string         `json:"distinct_id"`
	Event      string         `json:"event"`
	Properties map[string]any `json:"properties"`
	Timestamp  time.Time      `json:"timestamp"`
	UUID       string         `json:"uuid"`
}

// errorIdentity must not keep the error alive. A weak pointer names the object rather than its address, so a new error
// allocated where a collected one lived is not mistaken for it. The digest separates content changes on one object.
type errorIdentity struct {
	typeOf reflect.Type
	object weak.Pointer[byte]
	digest [sha256.Size]byte
}

// New starts a best-effort exception exporter. Disabled PostHog configuration creates no worker.
func New(cfg Config) (*Capturer, error) {
	if !cfg.Active {
		return nil, nil
	}
	if cfg.APIKey == "" {
		return nil, errors.New("PostHog API key is required when capture is active")
	}
	u, err := url.Parse(cfg.URL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return nil, errors.New("PostHog URL must be an HTTP(S) URL without credentials, query, or fragment")
	}
	if cfg.Service == "" {
		cfg.Service = "pusher"
	}
	if cfg.Environment == "" {
		cfg.Environment = "development"
	}
	if cfg.Release == "" {
		cfg.Release = "unknown"
	}
	path := "/batch/"
	if os.Getenv("POSTHOG_CAPTURE_MODE") == "v1" {
		path = "/i/v1/analytics/events"
	}
	ctx, cancel := context.WithCancel(context.Background())
	c := &Capturer{
		cfg: cfg, endpoint: strings.TrimRight(cfg.URL, "/") + path, modeV1: path != "/batch/",
		client: &http.Client{Timeout: requestTimeout}, ctx: ctx, cancel: cancel,
		wake: make(chan struct{}, 1), done: make(chan struct{}), seen: make(map[errorIdentity]struct{}),
	}
	go c.run()
	return c, nil
}

// Capture queues one exception without waiting for network I/O. A pointer error with an unchanged sanitized value is
// deduplicated while its identity remains in the bounded set; non-pointer values are never deduplicated.
func (c *Capturer) Capture(reason any, handled bool) {
	c.capture(reason, handled, callerFrames(2))
}

func (c *Capturer) capture(reason any, handled bool, frames []runtime.Frame) {
	if c == nil || reason == nil {
		return
	}
	c.mu.Lock()
	unavailable := c.closed || len(c.events) >= maxQueue
	c.mu.Unlock()
	if unavailable {
		return
	}
	value := exceptionValue(reason)
	event, err := c.newEvent(reason, value, handled, frames)
	if err != nil {
		slog.Warn("PostHog exception could not be prepared", "reason", err.Error())
		return
	}
	identity, hasIdentity := identify(reason, value)

	c.mu.Lock()
	if c.closed || len(c.events) >= maxQueue {
		c.mu.Unlock()
		return
	}
	if hasIdentity {
		if _, duplicate := c.seen[identity]; duplicate {
			c.mu.Unlock()
			return
		}
		c.remember(identity)
	}
	c.events = append(c.events, event)
	flushNow := len(c.events) >= flushAt
	c.mu.Unlock()
	if flushNow {
		c.signal()
	}
}

// Close stops new captures and flushes pending events until ctx ends.
func (c *Capturer) Close(ctx context.Context) error {
	if c == nil {
		return nil
	}
	if ctx == nil {
		ctx = context.Background()
	}
	c.mu.Lock()
	c.closed = true
	c.mu.Unlock()
	stopCancel := context.AfterFunc(ctx, c.cancel)
	defer stopCancel()
	c.signal()
	select {
	case <-c.done:
		return nil
	case <-ctx.Done():
		c.cancel()
		return ctx.Err()
	}
}

func (c *Capturer) remember(identity errorIdentity) {
	if len(c.seenOrder) == maxSeen {
		oldest := c.seenOrder[0]
		delete(c.seen, oldest)
		copy(c.seenOrder, c.seenOrder[1:])
		c.seenOrder = c.seenOrder[:len(c.seenOrder)-1]
	}
	c.seen[identity] = struct{}{}
	c.seenOrder = append(c.seenOrder, identity)
}

func identify(reason any, value string) (errorIdentity, bool) {
	pointer := reflect.ValueOf(reason)
	if !pointer.IsValid() || pointer.Kind() != reflect.Pointer || pointer.IsNil() {
		return errorIdentity{}, false
	}
	return errorIdentity{
		typeOf: pointer.Type(),
		object: weak.Make((*byte)(pointer.UnsafePointer())),
		digest: sha256.Sum256([]byte(redactDiagnostic(value))),
	}, true
}

func (c *Capturer) newEvent(reason any, value string, handled bool, frames []runtime.Frame) (captureEvent, error) {
	distinctID, err := uuid.NewRandom()
	if err != nil {
		return captureEvent{}, err
	}
	eventID, err := uuid.NewV7()
	if err != nil {
		return captureEvent{}, err
	}
	mechanism := map[string]any{"type": "generic", "handled": handled}
	properties := SanitizePostHogException(map[string]any{
		"$exception_level":        "error",
		"$process_person_profile": false,
		"service":                 c.cfg.Service,
		"environment":             c.cfg.Environment,
		"release":                 c.cfg.Release,
		"entryPoint":              "pusher.error",
		"$exception_list": []any{map[string]any{
			"type":       exceptionType(reason),
			"value":      value,
			"mechanism":  mechanism,
			"stacktrace": stacktrace(frames),
		}},
	})
	properties["$geoip_disable"] = true
	properties["$lib"] = "posthog-go"
	properties["$lib_version"] = "1"
	return captureEvent{
		DistinctID: distinctID.String(), Event: "$exception", Properties: properties,
		Timestamp: time.Now().UTC(), UUID: eventID.String(),
	}, nil
}

func exceptionType(reason any) string {
	if reason == nil {
		return "unknown"
	}
	return reflect.TypeOf(reason).String()
}

func exceptionValue(reason any) (value string) {
	defer func() {
		if recover() != nil {
			value = "<exception while formatting panic value>"
		}
	}()
	if err, ok := reason.(error); ok {
		return err.Error()
	}
	return fmt.Sprint(reason)
}

func callerFrames(skip int) []runtime.Frame {
	pcs := make([]uintptr, 48)
	n := runtime.Callers(skip+2, pcs)
	frames := runtime.CallersFrames(pcs[:n])
	out := make([]runtime.Frame, 0, n)
	for {
		frame, more := frames.Next()
		if !strings.Contains(frame.Function, "/internal/posthog.") && !strings.HasPrefix(frame.Function, "log/slog.") {
			out = append(out, frame)
		}
		if !more {
			break
		}
	}
	return out
}

func parseStack(stack string) []runtime.Frame {
	lines := strings.Split(stack, "\n")
	frames := make([]runtime.Frame, 0, len(lines)/2)
	for i := 0; i+1 < len(lines); {
		function := strings.TrimSpace(lines[i])
		location := strings.TrimSpace(lines[i+1])
		if !strings.Contains(function, "(") || !strings.HasSuffix(function, ")") {
			i++
			continue
		}
		fields := strings.Fields(location)
		if len(fields) == 0 {
			i++
			continue
		}
		colon := strings.LastIndexByte(fields[0], ':')
		if colon < 1 {
			i++
			continue
		}
		line, err := strconv.Atoi(fields[0][colon+1:])
		if err != nil {
			i++
			continue
		}
		function = strings.TrimSuffix(function, "()")
		if !strings.Contains(function, "/internal/posthog.") && !strings.HasPrefix(function, "runtime/debug.Stack") && !strings.HasPrefix(function, "log/slog.") {
			frames = append(frames, runtime.Frame{Function: function, File: fields[0][:colon], Line: line})
		}
		i += 2
	}
	return frames
}

func stacktrace(frames []runtime.Frame) map[string]any {
	projected := make([]any, 0, len(frames))
	for _, frame := range frames {
		function := frame.Function
		if i := strings.LastIndex(function, "/"); i >= 0 {
			function = function[i+1:]
		}
		module := ""
		if i := strings.IndexByte(function, '.'); i >= 0 {
			module, function = function[:i], function[i+1:]
		}
		projected = append(projected, map[string]any{
			"filename": frameFile(frame.File), "function": function, "module": module,
			"lineno": frame.Line, "in_app": !strings.HasPrefix(module, "runtime"), "platform": "go",
		})
	}
	return map[string]any{"type": "raw", "frames": projected}
}

func frameFile(file string) string {
	if i := strings.LastIndexAny(file, "/\\"); i >= 0 {
		return file[i+1:]
	}
	return file
}

func (c *Capturer) run() {
	ticker := time.NewTicker(flushInterval)
	defer ticker.Stop()
	defer close(c.done)
	for {
		select {
		case <-c.ctx.Done():
			return
		case <-c.wake:
			c.flushPending(false)
		case <-ticker.C:
			c.flushPending(true)
		}
		c.mu.Lock()
		closed, empty := c.closed, len(c.events) == 0
		c.mu.Unlock()
		if closed && empty {
			return
		}
	}
}

func (c *Capturer) flushPending(force bool) {
	for {
		c.mu.Lock()
		force = force || c.closed
		if len(c.events) == 0 || (!force && len(c.events) < flushAt) {
			c.mu.Unlock()
			return
		}
		n := min(len(c.events), flushAt)
		batch := append([]captureEvent(nil), c.events[:n]...)
		c.events = c.events[n:]
		c.mu.Unlock()
		if err := c.send(batch); err != nil {
			slog.Warn("PostHog exception batch failed", "reason", err.Error())
		}
	}
}

func (c *Capturer) send(events []captureEvent) error {
	createdAt := time.Now().UTC()
	payload := map[string]any{"api_key": c.cfg.APIKey, "batch": events}
	if c.modeV1 {
		payload["created_at"] = createdAt
	} else {
		payload["sent_at"] = createdAt
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(c.ctx, http.MethodPost, c.endpoint, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := c.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode/100 != 2 {
		return fmt.Errorf("PostHog returned HTTP %d", resp.StatusCode)
	}
	return nil
}

func (c *Capturer) signal() {
	select {
	case c.wake <- struct{}{}:
	default:
	}
}
