package posthog

import (
	"context"
	"log/slog"
	"net/http"
	"runtime/debug"
)

type handler struct {
	capturer *Capturer
	next     slog.Handler
	attrs    []slog.Attr
	prefix   string
}

// Handler forwards log records unchanged and captures only original error or panic attributes.
func (c *Capturer) Handler(next slog.Handler) slog.Handler {
	return &handler{capturer: c, next: next}
}

func (h *handler) Enabled(ctx context.Context, level slog.Level) bool {
	return level >= slog.LevelError || h.next.Enabled(ctx, level)
}

func (h *handler) WithAttrs(attrs []slog.Attr) slog.Handler {
	all := append([]slog.Attr(nil), h.attrs...)
	for _, attr := range attrs {
		all = append(all, slog.Attr{Key: h.prefix + attr.Key, Value: attr.Value})
	}
	return &handler{capturer: h.capturer, next: h.next.WithAttrs(attrs), attrs: all, prefix: h.prefix}
}

func (h *handler) WithGroup(name string) slog.Handler {
	return &handler{capturer: h.capturer, next: h.next.WithGroup(name), attrs: h.attrs, prefix: h.prefix + name + "."}
}

func (h *handler) Handle(ctx context.Context, record slog.Record) error {
	var panicReason, errorReason any
	var stack string
	var hasPanic, hasError bool
	var walk func(slog.Attr)
	walk = func(attr slog.Attr) {
		value := attr.Value.Resolve()
		if value.Kind() == slog.KindGroup {
			for _, child := range value.Group() {
				walk(child)
			}
			return
		}
		switch attr.Key {
		case "panic":
			if reason := value.Any(); reason != nil && !hasPanic {
				panicReason, hasPanic = reason, true
			}
		case "error":
			if reason := value.Any(); reason != nil && !hasError {
				errorReason, hasError = reason, true
			}
		case "stack":
			if stack == "" && value.Kind() == slog.KindString {
				stack = value.String()
			}
		}
	}
	for _, attr := range h.attrs {
		walk(attr)
	}
	record.Attrs(func(attr slog.Attr) bool { walk(attr); return true })
	if record.Level >= slog.LevelError {
		frames := callerFrames(2)
		if stack != "" {
			if original := parseStack(stack); len(original) > 0 {
				frames = original
			}
		}
		if hasPanic {
			h.capturer.capture(panicReason, false, frames)
		} else if hasError {
			h.capturer.capture(errorReason, true, frames)
		}
	}
	if !h.next.Enabled(ctx, record.Level) {
		return nil
	}
	return h.next.Handle(ctx, record)
}

// Recover captures a request panic and re-panics with the exact original value for outer middleware.
func (c *Capturer) Recover(next http.Handler) http.Handler {
	if c == nil {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if reason := recover(); reason != nil {
				c.capture(reason, false, parseStack(string(debug.Stack())))
				panic(reason)
			}
		}()
		next.ServeHTTP(w, r)
	})
}
