package core

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"slices"

	"github.com/workadventure/workadventure/server-go/internal/metrics"
	"github.com/workadventure/workadventure/server-go/internal/spacestate"
)

func (s *spaceState) toMembers(match func(*spaceMember) bool, m *Msg) {
	for _, id := range s.order {
		if member := s.members[id]; match(member) {
			member.peer.Send(m)
		}
	}
}

// breakDown is the room's (see state.breakDown): after a panic, the members are kicked, and so is whoever joins
// until the space is dropped.
func (s *spaceState) breakDown() {
	s.broken = true
	for _, m := range s.members {
		m.peer.Kick(errBrokenReason)
	}
}

func (s *spaceState) join(p Peer, j SpaceJoin, reply func(error)) {
	if s.broken {
		reply(errors.New(errBrokenReason))
		p.Kick(errBrokenReason)
		return
	}
	id := j.User.ID
	if existing := s.members[id]; existing != nil {
		reply(nil) // joined twice: already a member
		return
	}
	if s.filterSet && s.filter != j.Filter {
		reply(ErrFilterMismatch)
		return
	}
	if !s.filterSet {
		s.filter, s.filterSet = j.Filter, true
		s.media = slices.ContainsFunc(j.PropertiesToSync, func(p string) bool {
			return p == "cameraState" || p == "microphoneState" || p == "screenSharingState"
		})
		s.showVoiceIndicator = s.media || slices.Contains(j.PropertiesToSync, "showVoiceIndicator")
	}
	m := &spaceMember{peer: p, user: j.User}
	s.toMembers(func(o *spaceMember) bool { return o.watching && s.visible(&o.user, &m.user) }, NewMsg(SpaceUserAdded{Space: s.local, User: m.user}, true))
	s.members[id] = m
	s.order = append(s.order, id)

	reply(nil)
	state, _ := json.Marshal(s.state)
	p.Send(NewMsg(SpaceStatePatch{Space: s.local, Patch: `[{"op":"replace","path":"","value":` + string(state) + `}]`}, true))
	if s.media {
		p.Send(NewMsg(SpacePrivateEvent{Space: s.local, ReceiverID: id, Sender: m.user, Event: SwitchStrategy{Strategy: s.strategy}}, true))
		if s.hasLiveKit() {
			s.askWorld(j.User.PlayURI)
		}
		s.evaluate()
	}
	s.syncPresence(id)
}

func (s *spaceState) watch(id string, notMember func()) {
	m := s.members[id]
	if m == nil {
		if notMember != nil {
			notMember()
		}
		return
	}
	if m.watching {
		return
	}
	users := make([]SpaceUser, 0, len(s.order))
	for _, o := range s.order {
		if u := &s.members[o].user; s.visible(&m.user, u) {
			users = append(users, *u)
		}
	}
	metadata, _ := json.Marshal(s.metadata)
	m.peer.Send(NewMsg(SpaceUsersInit{Space: s.local, Users: users, Metadata: string(metadata)}, true))
	m.watching = true
	if s.media && !s.inFilter(&m.user) {
		// As handleUserToNotifyAdded: a new watcher learns the current strategy, which may have changed since it
		// joined (a space that grew to LiveKit tells only those taking part).
		s.tellStrategy(m)
	}
	s.connect(id, s.inFilterMember)
	s.evaluate()
	s.syncPresence(id)
}

func (s *spaceState) tellStrategy(m *spaceMember) {
	m.peer.Send(NewMsg(SpacePrivateEvent{Space: s.local, ReceiverID: m.user.ID, Sender: m.user, Event: SwitchStrategy{Strategy: s.strategy}}, true))
}

// Roles of the LIVE_STREAMING_USERS_WITH_FEEDBACK filter: speakers broadcast, listeners show they follow.

// WebRTC connections follow the events of WebRTCCommunicationStrategy: a watcher meets the members in the filter
// (watch); a watcher entering the filter meets the other watchers; leaving the filter drops the watchers outside
// it; unwatching or leaving drops everything.

// connect establishes a connection from id to each other member that matches and has none with it yet.
func (s *spaceState) connect(id string, match func(*spaceMember) bool) {
	if !s.media || s.strategy != strategyWebRTC {
		return
	}
	for _, o := range s.order {
		if _, ok := s.conns[[2]string{id, o}]; o != id && !ok && match(s.members[o]) {
			s.establish(id, o)
		}
	}
}

// drop closes the connections between id and each other member that matches.
func (s *spaceState) drop(id string, match func(*spaceMember) bool) {
	for _, o := range s.order {
		if o != id && match(s.members[o]) {
			s.disconnect(id, o)
			s.disconnect(o, id)
		}
	}
}

func (s *spaceState) restart(senderID, receiverID string, connectionID *string) {
	sender, receiver := s.members[senderID], s.members[receiverID]
	if !s.media || s.strategy != strategyWebRTC || sender == nil || receiver == nil {
		return
	}
	existing, ok := s.conns[[2]string{senderID, receiverID}]
	if !ok {
		existing, ok = s.conns[[2]string{receiverID, senderID}]
	}
	if ok && connectionID != nil && *connectionID != existing {
		return
	}
	s.establish(receiverID, senderID)
}

// establish starts a WebRTC connection: b receives initiator=true towards a, a receives initiator=false towards b
// (WebRTCCommunicationStrategy.establishConnection(a, b) sends both webRtcStartMessage).
func (s *spaceState) establish(a, b string) {
	ma, mb := s.members[a], s.members[b]
	conn := newUUID()
	s.conns[[2]string{a, b}], s.conns[[2]string{b, a}] = conn, conn
	mb.peer.Send(NewMsg(SpacePrivateEvent{Space: s.local, ReceiverID: b, Sender: ma.user, Event: WebRTCStart{UserID: a, Initiator: true, ConnectionID: conn}}, true))
	ma.peer.Send(NewMsg(SpacePrivateEvent{Space: s.local, ReceiverID: a, Sender: mb.user, Event: WebRTCStart{UserID: b, Initiator: false, ConnectionID: conn}}, true))
}

func (s *spaceState) unwatch(id string) {
	m := s.members[id]
	if m == nil || !m.watching {
		return
	}
	m.watching = false
	s.drop(id, s.inFilterMember)
	s.evaluate()
	s.syncPresence(id)
}

// closedBy records that closer's front closed its peer with other: a front does so when a user leaves its list
// (SimplePeer, observeUserLeft), which a change of role does in a live-streaming space. other is told, and the
// connection can be established again once both still want it.
func (s *spaceState) closedBy(closer, other string) {
	if _, ok := s.conns[[2]string{closer, other}]; !ok {
		return
	}
	delete(s.conns, [2]string{other, closer})
	s.disconnect(closer, other)
}

// disconnect tells receiver to drop its WebRTC connection with sender, if there is one.
func (s *spaceState) disconnect(sender, receiver string) {
	key := [2]string{sender, receiver}
	if _, ok := s.conns[key]; !ok {
		return
	}
	delete(s.conns, key)
	from, to := s.members[sender], s.members[receiver]
	if from == nil || to == nil {
		return // a member that left is announced by SpaceUserRemoved instead
	}
	to.peer.Send(NewMsg(SpacePrivateEvent{Space: s.local, ReceiverID: receiver, Sender: from.user, Event: WebRTCDisconnect{UserID: sender}}, true))
}

func (s *spaceState) leave(id string) {
	m := s.members[id]
	if m == nil {
		return
	}
	s.drop(id, anyMember)
	if s.rec != nil && s.rec.recorder.ID == id {
		s.stopByServer() // the recorder left
	}
	delete(s.members, id)
	s.order = slices.DeleteFunc(s.order, func(o string) bool { return o == id })
	s.toMembers(func(o *spaceMember) bool { return o.watching && s.visible(&o.user, &m.user) }, NewMsg(SpaceUserRemoved{Space: s.local, UserID: id}, true))
	// RaiseHandManager: no ghost in the queue nor among the floor holders. ScreenAnnotationManager: nothing drawn on its share.
	metrics.Ignore("space.updateState", s.updateState(func(st *spacestate.SpaceState) error {
		st.RaisedHands = removeHand(st.RaisedHands, id)
		st.FloorHolders = removeFloorHolder(st.FloorHolders, id)
		forgetScreenAnnotations(st, id)
		return nil
	}))
	s.evaluate()
	s.syncPresence(id)
}

// update merges the masked fields of from into the member and tells the watchers. onlyChanged drops the fields
// whose value does not change (SetPlayerDetailsMessage carries the whole state, not a change).
func (s *spaceState) update(id string, from SpaceUser, mask, allowed []string, onlyChanged bool) {
	m := s.members[id]
	if m == nil {
		return
	}
	kept := s.filterMask(m, from, mask, allowed, onlyChanged)
	s.logUpdate(m, from, mask, kept, onlyChanged)
	if len(kept) == 0 {
		return
	}
	old := m.user
	for _, path := range kept {
		m.user.apply(from, path)
	}
	relisted := s.notifyWatchers(id, m, old, kept)
	if m.watching && s.filter == FilterLiveStreamingUsersWithFeedback && roleOf(&old) != roleOf(&m.user) {
		relisted = s.notifySelfRoleChange(id, m, old, relisted)
	}
	s.syncConnectionsOnUpdate(id, m, old, relisted)
	s.syncPostUpdate(id, m, old)
}

func (s *spaceState) filterMask(m *spaceMember, from SpaceUser, mask, allowed []string, onlyChanged bool) []string {
	kept := make([]string, 0, len(mask))
	for _, path := range mask {
		if !slices.Contains(allowed, path) || slices.Contains(kept, path) {
			continue
		}
		if onlyChanged && path == "showVoiceIndicator" && !s.showVoiceIndicator {
			continue
		}
		if onlyChanged {
			before := m.user
			before.apply(from, path)
			if spaceUserEqual(before, m.user) {
				continue
			}
		}
		kept = append(kept, path)
	}
	return kept
}

// notifyWatchers sends appear, change, or disappear notifications to each watcher
// depending on visibility before and after the update.
func (s *spaceState) notifyWatchers(id string, m *spaceMember, old SpaceUser, kept []string) []string {
	added := NewMsg(SpaceUserAdded{Space: s.local, User: m.user}, true)
	removed := NewMsg(SpaceUserRemoved{Space: s.local, UserID: id}, true)
	updated := NewMsg(SpaceUserUpdated{Space: s.local, User: m.user, Mask: kept}, true)
	var relisted []string // members whose view of id (or id's view of them) changed
	for _, o := range s.order {
		w := s.members[o]
		if !w.watching {
			continue
		}
		was, is := s.visible(&w.user, &old), s.visible(&w.user, &m.user)
		switch {
		case !was && is:
			w.peer.Send(added)
			relisted = append(relisted, o)
		case was && !is:
			w.peer.Send(removed)
			s.closedBy(o, id)
			relisted = append(relisted, o)
		case was && is:
			w.peer.Send(updated)
		}
	}
	return relisted
}

func (s *spaceState) notifySelfRoleChange(id string, m *spaceMember, old SpaceUser, relisted []string) []string {
	for _, o := range s.order {
		if o == id {
			continue
		}
		u := &s.members[o].user
		switch was, is := s.visible(&old, u), s.visible(&m.user, u); {
		case !was && is:
			m.peer.Send(NewMsg(SpaceUserAdded{Space: s.local, User: *u}, true))
			relisted = append(relisted, o)
		case was && !is:
			m.peer.Send(NewMsg(SpaceUserRemoved{Space: s.local, UserID: o}, true))
			s.closedBy(id, o)
			relisted = append(relisted, o)
		}
	}
	return relisted
}

func (s *spaceState) syncConnectionsOnUpdate(id string, m *spaceMember, old SpaceUser, relisted []string) {
	if !s.inFilter(&old) && s.inFilter(&m.user) && !m.watching && s.media {
		s.tellStrategy(m) // handleUserAdded: entering the filter, it learns the current strategy
	}
	switch was, is := s.inFilter(&old), s.inFilter(&m.user); {
	case !was && is && m.watching:
		s.connect(id, watching)
	case was && !is:
		if !m.watching {
			s.drop(id, anyMember)
		}
		s.drop(id, func(o *spaceMember) bool { return o.watching && !s.inFilter(&o.user) })
	}
	if !s.media || s.strategy != strategyWebRTC {
		return
	}
	for _, o := range relisted {
		if o == id {
			continue
		}
		om := s.members[o]
		if (s.inFilter(&m.user) && om.watching) || (s.inFilter(&om.user) && m.watching) {
			if _, ok := s.conns[[2]string{id, o}]; !ok {
				s.establish(id, o)
			}
		}
	}
}

func (s *spaceState) syncPostUpdate(id string, m *spaceMember, old SpaceUser) {
	s.evaluate()
	s.syncPresence(id)
	if s.filter != FilterAllUsers && old.Megaphone != m.user.Megaphone && s.meeting != nil {
		s.meeting.SetActive(id, m.user.Megaphone) // a speaker went on or off air
	}
	if old.ScreenSharingState && !m.user.ScreenSharingState {
		// What was drawn on a share goes away with it.
		metrics.Ignore("space.updateState", s.updateState(func(st *spacestate.SpaceState) error {
			forgetScreenAnnotations(st, id)
			return nil
		}))
	}
	if old.Megaphone && !m.user.Megaphone {
		// A floor holder who stops streaming no longer holds the floor.
		metrics.Ignore("space.updateState", s.updateState(func(st *spacestate.SpaceState) error {
			st.FloorHolders = removeFloorHolder(st.FloorHolders, id)
			return nil
		}))
	}
}

// logUpdate traces, in debug, each update a member sends: what it asked, what changes, what it already had.
func (s *spaceState) logUpdate(m *spaceMember, from SpaceUser, mask, kept []string, playerDetails bool) {
	if !slog.Default().Enabled(context.Background(), slog.LevelDebug) {
		return
	}
	origin := "updateSpaceUser"
	if playerDetails {
		origin = "setPlayerDetails"
	}
	values := make([]any, 0, 2*len(mask))
	for _, path := range mask {
		after := m.user
		after.apply(from, path)
		values = append(values, slog.Group(path, "sent", fieldValue(after, path), "had", fieldValue(m.user, path)))
	}
	slog.Debug("space user update", "space", s.local, "spaceUserId", m.user.ID, "user", m.user.UUID, "name", m.user.Name,
		"origin", origin, "mask", mask, "kept", kept, "changed", !spaceUserEqual(m.user, applied(m.user, from, kept)),
		slog.Group("fields", values...))
}

func (s *spaceState) setMetadata(senderID string, delta map[string]json.RawMessage) {
	if s.members[senderID] == nil || len(delta) == 0 {
		return
	}
	for k, v := range delta {
		s.metadata[k] = v
	}
	b, _ := json.Marshal(delta)
	s.toMembers(func(*spaceMember) bool { return true }, NewMsg(SpaceMetadataUpdated{Space: s.local, Metadata: string(b)}, true))
}

func (s *spaceState) publicEvent(senderID string, payload []byte, notMember func()) {
	sender := s.members[senderID]
	if sender == nil {
		notMember()
		return
	}
	s.toMembers(func(o *spaceMember) bool { return o != sender }, NewMsg(SpacePublicEvent{Space: s.local, Sender: sender.user, Payload: payload}, true))
}

func (s *spaceState) privateEvent(senderID, receiverID string, payload []byte, notMember func()) {
	sender := s.members[senderID]
	if sender == nil {
		notMember()
		return
	}
	if receiver := s.members[receiverID]; receiver != nil {
		receiver.peer.Send(NewMsg(SpacePrivateEvent{Space: s.local, ReceiverID: receiverID, Sender: sender.user, Event: RelayedEvent{Payload: payload}}, true))
	}
}

// newUUID returns a random (version 4) UUID.
func newUUID() string {
	var b [16]byte
	_, _ = rand.Read(b[:])
	b[6] = b[6]&0x0f | 0x40
	b[8] = b[8]&0x3f | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:])
}
