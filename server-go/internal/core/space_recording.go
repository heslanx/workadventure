package core

import (
	"context"
	"errors"
	"log/slog"
	"sync"
	"time"

	"github.com/workadventure/workadventure/server-go/internal/metrics"
	"github.com/workadventure/workadventure/server-go/internal/spacestate"
)

// Recording a space (RecordingManager of the back): one recording at a time, by one member. The space moves to
// LiveKit, a LiveKit egress records its room into S3, and the space state tells everyone: starting, recording,
// stopping, then idle once the file is written, which is when the front lists it. The egress is watched by
// asking its status (the back waited for LiveKit's webhooks); it stops when the recorder leaves, or when nobody
// streams any more.

// Egress records LiveKit rooms. Its calls run off the space's goroutine.
type Egress interface {
	Start(ctx context.Context, room string, recorder SpaceUser) (egressID string, err error)
	Stop(ctx context.Context, egressID string) error
	// Status is what LiveKit says of the egress; its Status is EGRESS_STARTING, EGRESS_ACTIVE, EGRESS_ENDING,
	// EGRESS_COMPLETE, EGRESS_FAILED, EGRESS_ABORTED or EGRESS_LIMIT_REACHED.
	Status(ctx context.Context, egressID string) (EgressInfo, error)
}

// EgressInfo is an egress as LiveKit lists it; the times and files are known once it ended.
type EgressInfo struct {
	Status             string
	StartedAt, EndedAt time.Time // zero when unknown
	Error              string
	Files              []EgressFile
}

type EgressFile struct {
	Filename  string
	SizeBytes int64
	Duration  time.Duration
}

// RecordingEnded is what the admin is told when an egress ends (RecordingEventPayload, A23).
type RecordingEnded struct {
	SessionID, EgressID string
	Recorder            SpaceUser
	Info                EgressInfo
}

// recordingPoll is how often a running egress is asked for its status.
const (
	recordingPoll       = time.Second
	recordingDrainPolls = 600
)

var (
	errRecordingStartFailed = errors.New("Failed to start recording")
	errRecordingStopped     = errors.New("Space stopped while recording was starting")
)

type egressStartResult struct {
	id  string
	err error
}

type recordingHandoff struct {
	egress      Egress
	egressID    string
	startResult <-chan egressStartResult
	sessionID   string
	recorder    SpaceUser
	reporter    RecordingReporter
	reportOnce  *sync.Once
	stopping    bool
}

type recording struct {
	recorder    SpaceUser
	sessionID   string // recordingSessionId, for the admin
	egress      Egress // of the LiveKit the room is on (the world's, with A24)
	egressID    string
	status      spacestate.RecordingStatus
	stopAsked   bool // stop asked while starting
	starting    []func(error)
	startResult chan egressStartResult
	reportOnce  sync.Once
	handedOff   bool
	gen         int
}

func reportRecordingEnded(once *sync.Once, reporter RecordingReporter, ended RecordingEnded) {
	if reporter != nil {
		once.Do(func() { reporter.RecordingEnded(ended) })
	}
}

func egressEnded(status string) bool {
	switch status {
	case "EGRESS_COMPLETE", "EGRESS_FAILED", "EGRESS_ABORTED", "EGRESS_LIMIT_REACHED":
		return true
	default:
		return false
	}
}

func (h recordingHandoff) run() {
	ctx, cancel := context.WithTimeout(context.Background(), recordingDrainPolls*recordingPoll)
	defer cancel()
	id := h.egressID
	if id == "pending" {
		select {
		case result := <-h.startResult:
			if result.err != nil {
				return
			}
			id = result.id
		case <-ctx.Done():
			return
		}
	}
	if h.egress == nil || id == "" {
		return
	}
	if !h.stopping {
		if err := h.egress.Stop(ctx, id); err != nil {
			slog.Warn("cannot stop the recording while closing its space", "error", err)
		}
	}
	for attempt := 0; attempt < recordingDrainPolls; attempt++ {
		if attempt > 0 {
			select {
			case <-time.After(recordingPoll):
			case <-ctx.Done():
				return
			}
		}
		info, err := h.egress.Status(ctx, id)
		if err != nil {
			slog.Warn("cannot read the recording status while closing its space", "error", err)
			continue
		}
		if info.Status == "EGRESS_ACTIVE" {
			if err := h.egress.Stop(ctx, id); err != nil {
				slog.Warn("cannot retry stopping the recording while closing its space", "error", err)
			}
		}
		if egressEnded(info.Status) {
			reportRecordingEnded(h.reportOnce, h.reporter, RecordingEnded{
				SessionID: h.sessionID, EgressID: id, Recorder: h.recorder, Info: info,
			})
			return
		}
	}
	slog.Warn("recording did not finish before the space shutdown drain limit", "egressID", id)
}

// handoffRecording moves outstanding egress cleanup and reporting off the actor before it exits.
func (s *spaceState) handoffRecording() {
	r := s.rec
	if r == nil {
		return
	}
	handoff := recordingHandoff{
		egress: r.egress, egressID: r.egressID, startResult: r.startResult,
		sessionID: r.sessionID, recorder: r.recorder, reporter: s.mediaCfg.Recordings,
		reportOnce: &r.reportOnce, stopping: r.status == spacestate.RecordingStatusStopping,
	}
	r.handedOff = true
	s.rec = nil
	for _, reply := range r.starting {
		reply(errRecordingStopped)
	}
	if handoff.egressID != "" {
		go handoff.run()
	}
}

func (s *spaceState) publishRecording(status spacestate.RecordingStatus, recorder string) {
	r := recorder
	metrics.Ignore("space.updateState", s.updateState(func(st *spacestate.SpaceState) error {
		st.Recording = spacestate.RecordingState{Recording: status == spacestate.RecordingStatusRecording || status == spacestate.RecordingStatusStopping,
			Recorder: &r, Status: status}
		if recorder == "" {
			st.Recording.Recorder = nil
		}
		return nil
	}))
}

// startRecording answers StartRecording once the egress runs, or why not.
func (s *spaceState) startRecording(sender *SpaceUser, reply func(error)) {
	if !s.hasLiveKit() || !s.mediaCfg.Provider.CanRecord() || !s.media {
		reply(ErrNoRecording)
		return
	}
	if r := s.rec; r != nil {
		if r.recorder.ID != sender.ID {
			reply(map[spacestate.RecordingStatus]error{
				spacestate.RecordingStatusStarting:  errors.New("Recording is already starting"),
				spacestate.RecordingStatusRecording: errors.New("Recording already started"),
				spacestate.RecordingStatusStopping:  errors.New("Recording is already stopping"),
			}[r.status])
			return
		}
		if r.status == spacestate.RecordingStatusStarting {
			r.starting = append(r.starting, reply)
		} else {
			reply(nil)
		}
		return
	}
	s.recGen++
	s.rec = &recording{recorder: *sender, sessionID: newUUID(), status: spacestate.RecordingStatusStarting, starting: []func(error){reply}, gen: s.recGen}
	s.publishRecording(spacestate.RecordingStatusStarting, sender.ID)
	if s.strategy != strategyLiveKit {
		s.switchTo(strategyLiveKit) // a recording is a LiveKit room
	}
	s.lkSync()
	s.recordWhenReady()
}

// recordWhenReady starts the egress once the LiveKit room exists (lkSync calls it again when it is ready).
func (s *spaceState) recordWhenReady() {
	r := s.rec
	if r == nil || r.egressID != "" || r.status != spacestate.RecordingStatusStarting || s.lk.room != lkReady {
		return
	}
	egress := s.mediaCfg.Provider.EgressFor(s.lk.client)
	if egress == nil {
		s.endRecording(errRecordingStartFailed)
		return
	}
	r.egressID, r.egress = "pending", egress
	result := make(chan egressStartResult, 1)
	r.startResult = result
	recording := r
	gen, room, recorder := r.gen, s.roomName, r.recorder
	s.call(func() {
		id, err := egress.Start(context.Background(), room, recorder)
		result <- egressStartResult{id: id, err: err}
		s.later(func() {
			r := s.rec
			if r == nil || r.gen != gen {
				if err == nil && !recording.handedOff {
					s.call(func() { metrics.Ignore("egress.Stop", egress.Stop(context.Background(), id)) }) // the space moved on meanwhile
				}
				return
			}
			if err != nil {
				slog.Error("cannot start the recording", "room", room, "error", err)
				s.endRecording(errRecordingStartFailed)
				return
			}
			r.egressID = id
			s.watchEgress(gen)
		})
	})
}

// watchEgress asks the egress for its status until it ends.
func (s *spaceState) watchEgress(gen int) {
	s.after(recordingPoll, func() {
		r := s.rec
		if r == nil || r.gen != gen {
			return
		}
		id, egress := r.egressID, r.egress
		sessionID, recorder, reporter, reportOnce := r.sessionID, r.recorder, s.mediaCfg.Recordings, &r.reportOnce
		s.call(func() {
			info, err := egress.Status(context.Background(), id)
			status := info.Status
			ended := err == nil && egressEnded(status)
			if ended {
				reportRecordingEnded(reportOnce, reporter, RecordingEnded{SessionID: sessionID, EgressID: id, Recorder: recorder, Info: info})
			}
			s.later(func() {
				r := s.rec
				if r == nil || r.gen != gen {
					return
				}
				switch {
				case err != nil:
					slog.Warn("cannot read the recording's status", "error", err)
				case status == "EGRESS_ACTIVE" && r.status == spacestate.RecordingStatusStarting:
					r.status = spacestate.RecordingStatusRecording
					s.publishRecording(r.status, r.recorder.ID)
					for _, reply := range r.starting {
						reply(nil)
					}
					r.starting = nil
					if r.stopAsked {
						s.stopEgress()
					}
				case status == "EGRESS_ACTIVE" && r.status == spacestate.RecordingStatusStopping: // the stop was lost
					s.sendStop(r.egress, r.egressID)
				case ended:
					if r.status != spacestate.RecordingStatusStopping {
						slog.Warn("the recording ended by itself", "room", s.roomName, "status", status)
					}
					startErr := error(nil)
					if r.status == spacestate.RecordingStatusStarting {
						startErr = errRecordingStartFailed
					}
					s.endRecording(startErr)
					return
				}
				s.watchEgress(gen)
			})
		})
	})
}

// endRecording goes back to idle; the recorder stays in the state only when a file may be ready.
func (s *spaceState) endRecording(startErr error) {
	r := s.rec
	if r == nil {
		return
	}
	s.rec = nil
	for _, reply := range r.starting {
		reply(startErr)
	}
	recorder := r.recorder.ID
	if startErr != nil {
		recorder = ""
	}
	s.publishRecording(spacestate.RecordingStatusIdle, recorder)
	s.evaluate() // the space may go back to WebRTC now
}

// stopRecording is StopRecording: only the recorder stops it.
func (s *spaceState) stopRecording(sender *SpaceUser) error {
	r := s.rec
	if r == nil {
		return errors.New("No recording in progress")
	}
	if r.recorder.ID != sender.ID {
		return errors.New("User is not the one recording")
	}
	s.stopByServer()
	return nil
}

// stopByServer stops the recording, whoever asks: the recorder left, nobody streams any more.
func (s *spaceState) stopByServer() {
	r := s.rec
	if r == nil {
		return
	}
	if r.status == spacestate.RecordingStatusStarting {
		if r.egressID == "" { // the egress was not started yet: nothing to stop
			s.endRecording(errors.New("Recording stopped before it started"))
			return
		}
		r.stopAsked = true
		return
	}
	if r.status == spacestate.RecordingStatusRecording {
		s.stopEgress()
	}
}

func (s *spaceState) stopEgress() {
	r := s.rec
	r.status = spacestate.RecordingStatusStopping
	s.publishRecording(r.status, r.recorder.ID)
	s.sendStop(r.egress, r.egressID)
}

// sendStop asks the egress to stop. On failure watchEgress asks again while the egress says it is active.
func (s *spaceState) sendStop(egress Egress, id string) {
	s.call(func() {
		if err := egress.Stop(context.Background(), id); err != nil {
			slog.Warn("cannot stop the recording, will ask again", "error", err)
		}
	})
}
