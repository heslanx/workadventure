package ws

import (
	"time"

	"google.golang.org/protobuf/encoding/protowire"

	"github.com/workadventure/workadventure/server-go/internal/core"
	pb "github.com/workadventure/workadventure/server-go/internal/pb/messages"
)

type batchWindow struct {
	interval     time.Duration
	earlyFlush   time.Duration
	deadline     time.Time
	lastFlushAt  time.Time
	groupUpdates map[int32]int
	open         bool
}

func newBatchWindow(interval, earlyFlush time.Duration) batchWindow {
	if interval <= 0 {
		interval = batchDelay
	}
	if earlyFlush < 0 {
		earlyFlush = 0
	}
	if earlyFlush > interval {
		earlyFlush = interval
	}
	return batchWindow{interval: interval, earlyFlush: earlyFlush}
}

func (w *batchWindow) push(pending *moveQueue, m *core.Msg, now time.Time) (deadline time.Time, resetTimer, coalescedPosition bool) {
	if !w.open {
		w.deadline = now.Add(w.openingDelay(now))
		w.open = true
		resetTimer = true
	} else if w.earlyFlush > 0 && urgentBatchMessage(m) {
		if candidate := w.urgentDeadline(now); candidate.Before(w.deadline) {
			w.deadline = candidate
			resetTimer = true
		}
	}

	switch event := m.Event.(type) {
	case core.GroupUpdated:
		if index, ok := w.groupUpdates[event.GroupID]; ok {
			pending.items[index] = m
		} else {
			if w.groupUpdates == nil {
				w.groupUpdates = make(map[int32]int)
			}
			w.groupUpdates[event.GroupID] = len(pending.items)
			pending.items = append(pending.items, m)
		}
	case core.GroupDeleted:
		delete(w.groupUpdates, event.GroupID)
		pending.push(m)
	case core.GroupUsersUpdated:
		delete(w.groupUpdates, event.GroupID)
		pending.push(m)
	default:
		coalescedPosition = pending.push(m)
	}
	return w.deadline, resetTimer, coalescedPosition
}

// openingDelay flushes a batch that opens after an idle interval early; a batch opening while busy waits the full
// interval.
func (w *batchWindow) openingDelay(now time.Time) time.Duration {
	if w.earlyFlush > 0 && now.Sub(w.lastFlushAt) >= w.interval {
		return w.earlyFlush
	}
	return w.interval
}

func (w *batchWindow) urgentDeadline(now time.Time) time.Time {
	intervalMillis := int64(w.interval / time.Millisecond)
	if w.interval%time.Millisecond != 0 {
		intervalMillis++
	}
	halfMillis := intervalMillis / 2
	if intervalMillis%2 != 0 {
		halfMillis++
	}
	halfInterval := time.Duration(halfMillis) * time.Millisecond
	minimumSpacing := max(w.earlyFlush, halfInterval)
	return maxTime(now.Add(w.earlyFlush), w.lastFlushAt.Add(minimumSpacing))
}

func (w *batchWindow) flushed(now time.Time, nonEmpty bool) {
	w.open = false
	w.deadline = time.Time{}
	clear(w.groupUpdates)
	if nonEmpty && w.earlyFlush > 0 {
		w.lastFlushAt = now
	}
}

func urgentBatchMessage(m *core.Msg) bool {
	switch event := m.Event.(type) {
	case core.UserMoved:
		return !event.Position.Moving
	case core.UserLeft:
		return true
	default:
		return false
	}
}

func maxTime(a, b time.Time) time.Time {
	if a.After(b) {
		return a
	}
	return b
}

func subMessageType(entry []byte) string {
	entryNumber, entryType, tagLength := protowire.ConsumeTag(entry)
	if tagLength < 0 || entryNumber != 2 || entryType != protowire.BytesType {
		panic("ws: invalid sub-message batch entry")
	}
	payload, payloadLength := protowire.ConsumeBytes(entry[tagLength:])
	if payloadLength < 0 || tagLength+payloadLength != len(entry) {
		panic("ws: invalid sub-message payload")
	}

	descriptor := (&pb.SubMessage{}).ProtoReflect().Descriptor()
	oneof := descriptor.Oneofs().Get(0)
	for len(payload) > 0 {
		number, wireType, fieldTagLength := protowire.ConsumeTag(payload)
		if fieldTagLength < 0 {
			panic("ws: invalid sub-message field")
		}
		field := descriptor.Fields().ByNumber(number)
		if field != nil && field.ContainingOneof() == oneof {
			return string(field.Name())
		}
		fieldLength := protowire.ConsumeFieldValue(number, wireType, payload[fieldTagLength:])
		if fieldLength < 0 {
			panic("ws: invalid sub-message field value")
		}
		payload = payload[fieldTagLength+fieldLength:]
	}
	panic("ws: sub-message has no oneof field")
}
