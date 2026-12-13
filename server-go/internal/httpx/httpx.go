// Package httpx holds the HTTP helpers several packages of the server share.
package httpx

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"github.com/andybalholm/brotli"
)

// WriteJSON answers v as JSON with the status. HTML characters are left as they are, as JSON.stringify writes them
// in the TS servers. An encoding error is lost: the status is already sent.
func WriteJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	enc := json.NewEncoder(w)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(v)
}

var validQuality = regexp.MustCompile(`^[0-9]+([.][0-9]+)?$`)

// SendDocument writes dynamic HTML, compressing only when the caller says the body is safe to compress.
func SendDocument(w http.ResponseWriter, r *http.Request, body string, compress bool) {
	header := w.Header()
	header.Add("Vary", "Accept-Encoding")
	header.Set("Cache-Control", "no-cache")
	header.Set("Content-Type", "text/html; charset=utf-8")

	data := []byte(body)
	if compress {
		if encoding := preferredEncoding(strings.Join(r.Header.Values("Accept-Encoding"), ",")); encoding != "" {
			if compressed, err := compressBody(data, encoding); err == nil && len(compressed) < len(data) {
				data = compressed
				header.Set("Content-Encoding", encoding)
			}
		}
	}
	_, _ = w.Write(data)
}

func preferredEncoding(acceptEncoding string) string {
	qualities := map[string]float64{}
	for _, item := range strings.Split(acceptEncoding, ",") {
		parts := strings.Split(item, ";")
		name := strings.ToLower(strings.TrimSpace(parts[0]))
		if name == "" {
			continue
		}
		quality := 1.0
		for _, parameter := range parts[1:] {
			key, value, hasValue := strings.Cut(strings.TrimSpace(parameter), "=")
			if !strings.EqualFold(strings.TrimSpace(key), "q") {
				continue
			}
			if !hasValue {
				quality = 0
			} else {
				quality = parseQuality(strings.TrimSpace(value))
			}
		}
		qualities[name] = quality
	}

	brQuality := qualityFor(qualities, "br", "")
	gzipQuality := qualityFor(qualities, "gzip", "x-gzip")
	switch {
	case brQuality <= 0 && gzipQuality <= 0:
		return ""
	case brQuality >= gzipQuality:
		return "br"
	default:
		return "gzip"
	}
}

func qualityFor(qualities map[string]float64, explicit, alias string) float64 {
	if quality, ok := qualities[explicit]; ok {
		return quality
	}
	if alias != "" {
		if quality, ok := qualities[alias]; ok {
			return quality
		}
	}
	return qualities["*"]
}

func parseQuality(value string) float64 {
	if !validQuality.MatchString(value) {
		return 0
	}
	whole, fraction, _ := strings.Cut(value, ".")
	whole = strings.TrimLeft(whole, "0")
	if whole > "1" || whole == "1" && strings.Trim(fraction, "0") != "" {
		return 1
	}
	quality, err := strconv.ParseFloat(value, 64)
	if err != nil {
		return 0
	}
	return quality
}

func compressBody(body []byte, encoding string) ([]byte, error) {
	var buffer bytes.Buffer
	switch encoding {
	case "br":
		writer := brotli.NewWriterLevel(&buffer, 4)
		if _, err := writer.Write(body); err != nil {
			return nil, err
		}
		if err := writer.Close(); err != nil {
			return nil, err
		}
	case "gzip":
		writer, err := gzip.NewWriterLevel(&buffer, 6)
		if err != nil {
			return nil, err
		}
		if _, err := writer.Write(body); err != nil {
			return nil, err
		}
		if err := writer.Close(); err != nil {
			return nil, err
		}
	default:
		return nil, strconv.ErrSyntax
	}
	return buffer.Bytes(), nil
}
