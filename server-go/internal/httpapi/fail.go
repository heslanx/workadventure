package httpapi

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"

	"github.com/workadventure/workadventure/server-go/internal/admin"
	"github.com/workadventure/workadventure/server-go/internal/httpx"
)

func (api *API) fail(w http.ResponseWriter, r *http.Request, err error) {
	if err == nil {
		return
	}
	ctx := context.Background()
	if r != nil {
		ctx = r.Context()
	}
	slog.ErrorContext(ctx, "request failed", "error", err)

	var upstream *admin.HTTPError
	if errors.As(err, &upstream) && upstream != nil {
		status := upstream.Status
		if status < http.StatusOK || status > 599 {
			status = http.StatusBadGateway
		}
		if body, ok := admin.ParseErrorAPI(upstream.Body); ok {
			httpx.WriteJSON(w, status, body)
			return
		}
		message := upstream.StatusText
		if len(bytes.TrimSpace(upstream.Body)) > 0 && upstream.Message() != "" {
			message = fmt.Sprintf("An error occurred: %d %s", status, upstream.Message())
		}
		if message == "" {
			message = http.StatusText(status)
		}
		text(w, status, message)
		return
	}
	http.Error(w, http.StatusText(http.StatusInternalServerError), http.StatusInternalServerError)
}
