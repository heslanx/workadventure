package httpx

import "net/http"

// StatusWriter wraps an http.ResponseWriter to remember the first terminal HTTP status code (>= 200),
// while Unwrap keeps http.ResponseController working (for WebSocket Hijack and Flush).
type StatusWriter struct {
	http.ResponseWriter
	status int
}

// Status returns the recorded status code, or 0 if no headers or body have been written yet.
func (w *StatusWriter) Status() int {
	return w.status
}

// WriteHeader records the first terminal status code and forwards it to the wrapped writer.
func (w *StatusWriter) WriteHeader(code int) {
	if w.status == 0 && code >= http.StatusOK {
		w.status = code
	}
	w.ResponseWriter.WriteHeader(code)
}

// Write records 200 OK if no status has been set yet and forwards the bytes to the wrapped writer.
func (w *StatusWriter) Write(b []byte) (int, error) {
	if w.status == 0 {
		w.status = http.StatusOK
	}
	return w.ResponseWriter.Write(b)
}

// Unwrap returns the underlying http.ResponseWriter for http.ResponseController.
func (w *StatusWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }
