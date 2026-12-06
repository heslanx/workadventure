package analytics

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestVideoQualityEventIDUsesReadableAndUTF16Boundaries(t *testing.T) {
	sequence := uint64(7)
	if got, want := VideoQualityEventID("user", "stream", &sequence, 1700000000123), "user:stream:7:1700000000123"; got != want {
		t.Fatalf("readable ID = %q, want %q", got, want)
	}
	if got, want := VideoQualityEventID("user", "stream", nil, 1700000000123), "user:stream::1700000000123"; got != want {
		t.Fatalf("null-sequence ID = %q, want %q", got, want)
	}

	atLimit := strings.Repeat("😀", 125)
	readable := atLimit + ":s::1"
	if got := VideoQualityEventID(atLimit, "s", nil, 1); got != readable {
		t.Fatalf("255 UTF-16-unit ID was hashed or changed: got length %d, want readable value", len(got))
	}

	overLimit := strings.Repeat("😀", 126)
	tooLong := overLimit + ":s::1"
	digest := sha256.Sum256([]byte(tooLong))
	if got, want := VideoQualityEventID(overLimit, "s", nil, 1), hex.EncodeToString(digest[:]); got != want {
		t.Fatalf("over-limit ID = %q, want lowercase SHA-256 %q", got, want)
	}
}

func TestQueueCanonicalizesOnlyPusherVideoQualityEventIDsOnTheWire(t *testing.T) {
	batches := make(chan batch, 1)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var got batch
		if err := json.NewDecoder(r.Body).Decode(&got); err != nil {
			t.Errorf("decode analytics batch: %v", err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		batches <- got
		w.WriteHeader(http.StatusAccepted)
	}))
	defer server.Close()

	queue := New(Config{AdminURL: server.URL, Token: "token", InstanceID: "instance", Timeout: time.Second, MaxQueue: 10, MaxBatch: 10})
	queue.SetEnabled(true)
	at := time.UnixMilli(1700000000123).UTC()
	queue.Enqueue(Event{
		EventName: "media.video_quality.sample", Source: "pusher", ClientEventTime: Time(at), EventID: "legacy-with-sequence",
		UserUUID: "user-1", Properties: map[string]any{"streamId": "stream-1", "sampleSeq": uint64(12)},
	})
	queue.Enqueue(Event{
		EventName: "media.video_quality.sample", Source: "pusher", ClientEventTime: Time(at), EventID: "legacy-with-time-fallback",
		UserUUID: "user-1", Properties: map[string]any{"streamId": "stream-2", "sampleSeq": nil},
	})
	queue.Enqueue(Event{
		EventName: "meeting.ended", Source: "pusher", ClientEventTime: Time(at), EventID: "meeting-id",
		Properties: map[string]any{"streamId": "stream-3", "sampleSeq": uint64(99)},
	})
	queue.Enqueue(Event{
		EventName: "media.video_quality.sample", Source: "front", ClientEventTime: Time(at), EventID: "front-id",
		UserUUID: "user-1", Properties: map[string]any{"streamId": "stream-4", "sampleSeq": uint64(4)},
	})
	queue.Flush(t.Context())

	got := <-batches
	if len(got.Events) != 4 {
		t.Fatalf("wire batch has %d events, want 4", len(got.Events))
	}
	wantIDs := []string{
		"user-1:stream-1:12:1700000000123",
		"user-1:stream-2::1700000000123",
		"meeting-id",
		"front-id",
	}
	for i, want := range wantIDs {
		if got.Events[i].EventID != want {
			t.Errorf("wire event %d ID = %q, want %q", i, got.Events[i].EventID, want)
		}
	}
}
