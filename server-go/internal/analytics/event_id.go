package analytics

import (
	"crypto/sha256"
	"encoding/hex"
	"strconv"
	"time"
	"unicode/utf16"
)

const MaxEventIDLength = 255

// VideoQualityEventID returns the deterministic ID used by the pusher for a video-quality sample.
func VideoQualityEventID(userUUID, streamID string, sampleSeq *uint64, clientEventTimeMs uint64) string {
	sequence := ""
	if sampleSeq != nil {
		sequence = strconv.FormatUint(*sampleSeq, 10)
	}
	readable := userUUID + ":" + streamID + ":" + sequence + ":" + strconv.FormatUint(clientEventTimeMs, 10)
	if len(utf16.Encode([]rune(readable))) <= MaxEventIDLength {
		return readable
	}
	sum := sha256.Sum256([]byte(readable))
	return hex.EncodeToString(sum[:])
}

func canonicalVideoQualityEvent(event Event) Event {
	if event.EventName != "media.video_quality.sample" || event.Source != "pusher" || event.UserUUID == "" {
		return event
	}
	streamID, ok := event.Properties["streamId"].(string)
	if !ok || streamID == "" {
		return event
	}
	clientEventTime, err := time.Parse(time.RFC3339Nano, event.ClientEventTime)
	if err != nil || clientEventTime.UnixMilli() < 0 {
		return event
	}
	var sampleSeq *uint64
	switch value := event.Properties["sampleSeq"].(type) {
	case nil:
	case uint64:
		sampleSeq = &value
	default:
		return event
	}
	event.EventID = VideoQualityEventID(event.UserUUID, streamID, sampleSeq, uint64(clientEventTime.UnixMilli()))
	return event
}
