package ws

import (
	"math"
	"testing"

	"github.com/coder/websocket"
)

func TestNewSessionUsesConfiguredResumeStoreByteLimit(t *testing.T) {
	maxInt := int(^uint(0) >> 1)
	for _, test := range []struct {
		name       string
		configured int64
		want       int
	}{
		{name: "zero is unlimited per session", configured: 0, want: maxInt},
		{name: "positive limit", configured: 4096, want: 4096},
		{name: "limit saturates at int range", configured: math.MaxInt64, want: maxInt},
	} {
		t.Run(test.name, func(t *testing.T) {
			h := newHarness(t)
			h.srv.cfg.Pusher.ResumeStoreMaxBytes = test.configured
			client := h.dial(test.name, "", nil)
			session := sessionForUser(t, h, test.name)
			if got := session.t.store.maxBytes; got != test.want {
				t.Fatalf("resume store max bytes = %d, want %d", got, test.want)
			}
			if err := client.conn.Close(websocket.StatusNormalClosure, ""); err != nil {
				t.Fatalf("close test transport: %v", err)
			}
		})
	}
}
