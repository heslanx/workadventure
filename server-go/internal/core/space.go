package core

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"time"

	"github.com/workadventure/workadventure/server-go/internal/actor"
	"github.com/workadventure/workadventure/server-go/internal/spacestate"
)

// FilterType decides which members of a space a watcher sees. Same numbering as the FilterType protobuf enum.
type FilterType int32

const (
	FilterAllUsers FilterType = iota
	FilterLiveStreamingUsers
	FilterLiveStreamingUsersWithFeedback
)

var ErrFilterMismatch = errors.New("Space filter type mismatch")

// SpaceUser is a member of a space as the other members see it (SpaceUser in messages.proto). Values are copied
// into events: never mutate a SpaceUser in place once sent.
type SpaceUser struct {
	ID                                                          string // `${roomURL}_${userID}`: the front recomputes it
	Name, PlayURI, Color                                        string
	Textures                                                    []Texture
	IsLogged                                                    bool
	AvailabilityStatus                                          AvailabilityStatus
	RoomName, VisitCardURL, JitsiParticipantID, ChatID          *string
	Tags                                                        []string
	CameraState, MicrophoneState, ScreenSharingState, Megaphone bool
	UUID                                                        string
	ShowVoiceIndicator, AttendeesState, CPULimited              bool
	// The camera and the microphone the user wants on but their status holds off (away mode, busy...).
	CameraHeld, MicrophoneHeld bool
}

// Fields a client may change on itself with UpdateSpaceUserMessage (the rest comes from the server).
var clientMutableFields = []string{"microphoneState", "cameraState", "screenSharingState", "megaphoneState", "attendeesState", "cpuLimited", "cameraHeld", "microphoneHeld"}

// ClientMutableFields returns the SpaceUser fields a client may update on itself.
func ClientMutableFields() []string { return slices.Clone(clientMutableFields) }

// Fields the server itself updates from SetPlayerDetailsMessage.
var playerDetailFields = []string{"availabilityStatus", "chatID", "showVoiceIndicator", "characterTextures"}

func (u *SpaceUser) apply(from SpaceUser, path string) {
	switch path {
	case "microphoneState":
		u.MicrophoneState = from.MicrophoneState
	case "cameraState":
		u.CameraState = from.CameraState
	case "screenSharingState":
		u.ScreenSharingState = from.ScreenSharingState
	case "megaphoneState":
		u.Megaphone = from.Megaphone
	case "attendeesState":
		u.AttendeesState = from.AttendeesState
	case "cpuLimited":
		u.CPULimited = from.CPULimited
	case "cameraHeld":
		u.CameraHeld = from.CameraHeld
	case "microphoneHeld":
		u.MicrophoneHeld = from.MicrophoneHeld
	case "availabilityStatus":
		u.AvailabilityStatus = from.AvailabilityStatus
	case "chatID":
		u.ChatID = from.ChatID
	case "showVoiceIndicator":
		u.ShowVoiceIndicator = from.ShowVoiceIndicator
	case "characterTextures":
		u.Textures = slices.Clone(from.Textures)
	}
}

// Space events. Space is the name the client knows (without the world prefix).
type (
	SpaceUserAdded struct {
		Space string
		User  SpaceUser
	}
	SpaceUserUpdated struct {
		Space string
		User  SpaceUser // the whole user; the client only reads the fields in Mask
		Mask  []string
	}
	SpaceUserRemoved struct{ Space, UserID string }
	SpaceUsersInit   struct {
		Space    string
		Users    []SpaceUser
		Metadata string // JSON object
	}
	SpaceStatePatch struct{ Space, Patch string }
	// SpaceMetadataUpdated carries the keys that changed, as a JSON object.
	SpaceMetadataUpdated struct{ Space, Metadata string }
	// SpacePublicEvent relays a client's event (chat message, typing...) to the other members. Payload is the
	// event as the client encoded it: the core does not read it.
	SpacePublicEvent struct {
		Space   string
		Sender  SpaceUser
		Payload []byte
	}
	// SpacePrivateEvent goes to one member. Event is WebRTCStart, WebRTCDisconnect, SwitchStrategy, or
	// RelayedEvent (sent by another client, opaque to the core).
	SpacePrivateEvent struct {
		Space, ReceiverID string
		Sender            SpaceUser
		Event             PrivateEvent
	}
	WebRTCStart struct {
		UserID       string
		Initiator    bool
		ConnectionID string
	}
	WebRTCDisconnect struct{ UserID string }
	SwitchStrategy   struct{ Strategy string }
	RelayedEvent     struct{ Payload []byte }
)

// SpaceKey identifies a space: its world (the origin of the room URL, without an admin) and the name the front
// gives it. Events carry the name only.
type SpaceKey struct{ World, Local string }

// Space is a group of users sharing presence, events and media (a bubble, a meeting room, the whole world for
// the user list). Like a Room, it is an actor.
type Space struct {
	Key   SpaceKey
	a     *actor.Actor
	s     *spaceState
	calls chan func() // LiveKit calls, one at a time, off the actor
}

// Clock is the time a space reads and its timers run on. Tests give a fake one, which they advance by hand instead
// of sleeping.
type Clock interface {
	Now() time.Time
	AfterFunc(d time.Duration, f func()) (stop func() bool)
}

type RealClock struct{}

func (RealClock) Now() time.Time                                  { return time.Now() }
func (RealClock) AfterFunc(d time.Duration, f func()) func() bool { return time.AfterFunc(d, f).Stop }

// NewSpace is a space without LiveKit: its media go through WebRTC whatever its size.
func NewSpace(k SpaceKey) *Space { return NewSpaceWithMedia(k, Media{}) }

func NewSpaceWithMedia(k SpaceKey, media Media) *Space {
	if media.Clock == nil {
		media.Clock = RealClock{}
	}
	sp := &Space{Key: k, s: &spaceState{
		local: k.Local, members: map[string]*spaceMember{}, conns: map[[2]string]string{},
		state: spacestate.Empty(), metadata: map[string]json.RawMessage{},
		mediaCfg: media, strategy: strategyWebRTC, present: map[string]bool{}, roomName: k.World + "." + k.Local, lk: liveKitState{invited: map[string]bool{}},
	}}
	sp.a = actor.Start("space "+k.World+"."+k.Local, inboxSize, media.Clock, sp.s.breakDown)
	// Timers and LiveKit answers come back through later, dropped once the space stopped.
	sp.s.later, sp.s.after = sp.a.Later, sp.a.After
	if media.Meetings != nil {
		sp.s.meeting = media.Meetings.Open(sp.s.roomName, k.World, sp.s.kind, func() string { return sp.s.strategy })
	}
	if media.Provider != nil {
		sp.calls = make(chan func(), 64)
		go func() {
			for f := range sp.calls {
				f()
			}
		}()
		sp.s.call = func(f func()) { sp.calls <- f }
	}
	return sp
}

func (sp *Space) Stop() {
	_ = sp.a.Post(context.Background(), func() {
		sp.s.closeMeeting("closed")
		sp.s.handoffRecording()
	}) // the last closure before the actor ends
	sp.a.Stop()
	if sp.calls != nil {
		go func() { <-sp.a.Done(); close(sp.calls) }() // the last closures may still queue a call
	}
}
func (sp *Space) Done() <-chan struct{} { return sp.a.Done() }

type spaceState struct {
	local              string
	filter             FilterType
	filterSet          bool
	media              bool // propertiesToSync has camera, microphone or screen sharing: members meet through WebRTC
	showVoiceIndicator bool
	members            map[string]*spaceMember
	order              []string             // join order
	conns              map[[2]string]string // WebRTC connections, (sender, receiver) -> connection id
	state              spacestate.SpaceState
	metadata           map[string]json.RawMessage // free key/values of the scripting API

	// Media strategy (space_livekit.go).
	mediaCfg      Media
	strategy      string // WEBRTC or LIVEKIT
	roomName      string // the LiveKit room: the space's name, prefixed by its world
	lk            liveKitState
	worldAsked    bool   // the world's threshold was asked for (askWorld)
	worldMax      int    // the world's own MaxUsersForWebRTC; 0: the server's
	finalizing    string // the strategy left, until it is finalized
	finalizeTimer func() // stops the timer; nil when none runs
	finalizeGen   int
	backTimer     func()
	backGen       int
	rec           *recording      // space_recording.go
	meeting       MeetingReporter // nil without analytics (space_analytics.go)
	present       map[string]bool // the members the meeting counts
	recGen        int
	later         func(func())                                  // run on the space's goroutine, from a LiveKit answer
	after         func(d time.Duration, f func()) (stop func()) // run on the space's goroutine once d passed
	call          func(func())                                  // run a LiveKit call off the space's goroutine
	broken        bool                                          // a closure panicked: see breakDown
}

type spaceMember struct {
	peer     Peer
	user     SpaceUser
	watching bool // the member asked for the user list (AddSpaceFilterMessage)
}

// SpaceJoin is a JoinSpaceQuery.
type SpaceJoin struct {
	User             SpaceUser
	Filter           FilterType
	PropertiesToSync []string
}

// Join adds p to the space. reply runs on the space's goroutine before anything else about this space is sent
// to p: the front ignores messages of a space it has not got the answer for.
func (sp *Space) Join(ctx context.Context, p Peer, j SpaceJoin, reply func(error)) error {
	return sp.a.Post(ctx, func() { sp.s.join(p, j, reply) })
}

// Leave removes the member; reply runs once it is done.
func (sp *Space) Leave(ctx context.Context, userID string, reply func()) error {
	return sp.a.Post(ctx, func() {
		sp.s.leave(userID)
		if reply != nil {
			reply()
		}
	})
}

// Watch starts sending the user list to the member (AddSpaceFilterMessage). notMember runs if it is not one.
func (sp *Space) Watch(ctx context.Context, userID string, notMember func()) error {
	return sp.a.Post(ctx, func() { sp.s.watch(userID, notMember) })
}

func (sp *Space) Unwatch(ctx context.Context, userID string) error {
	return sp.a.Post(ctx, func() { sp.s.unwatch(userID) })
}

// UpdateUser applies a client's change of its own media state (UpdateSpaceUserMessage).
func (sp *Space) UpdateUser(ctx context.Context, userID string, u SpaceUser, mask []string) error {
	return sp.a.Post(ctx, func() { sp.s.update(userID, u, mask, clientMutableFields, false) })
}

// UpdatePlayerDetails applies a SetPlayerDetailsMessage (status, chat id, voice indicator).
func (sp *Space) UpdatePlayerDetails(ctx context.Context, userID string, u SpaceUser, mask []string) error {
	return sp.a.Post(ctx, func() { sp.s.update(userID, u, mask, playerDetailFields, true) })
}

func (sp *Space) PublicEvent(ctx context.Context, senderID string, payload []byte, notMember func()) error {
	return sp.a.Post(ctx, func() { sp.s.publicEvent(senderID, payload, notMember) })
}

func (sp *Space) PrivateEvent(ctx context.Context, senderID, receiverID string, payload []byte, notMember func()) error {
	return sp.a.Post(ctx, func() { sp.s.privateEvent(senderID, receiverID, payload, notMember) })
}

// RestartConnection re-establishes a WebRTC connection that failed on the front (MeetingConnectionRestartMessage).
// A connectionId that is not the current one is a stale request and is ignored.
func (sp *Space) RestartConnection(ctx context.Context, senderID, receiverID string, connectionID *string) error {
	return sp.a.Post(ctx, func() { sp.s.restart(senderID, receiverID, connectionID) })
}

// SetMetadata merges keys into the metadata of the space and sends them to every member, the sender included.
func (sp *Space) SetMetadata(ctx context.Context, userID string, delta map[string]json.RawMessage) error {
	return sp.a.Post(ctx, func() { sp.s.setMetadata(userID, delta) })
}
