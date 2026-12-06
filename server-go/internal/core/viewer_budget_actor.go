package core

import (
	"math"
	"sync"
	"time"
)

const viewerRerankInterval = 500 * time.Millisecond

var viewerStaggerPhase struct {
	sync.Mutex
	phase float64
}

type viewerSeatState struct {
	scene, full                   bool
	sceneChangedAt, fullChangedAt time.Time
	sentMoveVersion               uint64
	directStopVersion             uint64
}

type viewerBudgetState struct {
	members         map[int32]viewerSeatState
	origin          Position
	hasOrigin       bool
	viewportCenter  Position
	timerStop       func()
	timerGeneration uint64
	rankTicks       uint64
}

func newViewerBudgetState() *viewerBudgetState {
	return &viewerBudgetState{members: make(map[int32]viewerSeatState)}
}

func (s *state) viewerPeerEntered(viewer, peer *user) {
	if viewer.budget == nil || viewer == peer {
		return
	}
	if _, exists := viewer.budget.members[peer.id]; !exists {
		viewer.budget.members[peer.id] = viewerSeatState{}
	}
	s.scheduleViewerTick(viewer, 0)
}

func (s *state) viewerPeerLeft(viewer, peer *user) {
	if viewer.budget == nil || viewer == peer {
		return
	}
	if seat, exists := viewer.budget.members[peer.id]; exists {
		if seat.scene {
			viewer.peer.Send(NewMsg(UserLeft{UserID: peer.id}, true))
		}
		delete(viewer.budget.members, peer.id)
	}
	s.cancelViewerTick(viewer)
	s.scheduleViewerTick(viewer, 0)
}

func (s *state) viewerMove(viewer, peer *user) {
	if viewer.budget == nil || viewer == peer {
		return
	}
	seat, exists := viewer.budget.members[peer.id]
	if !exists || !seat.scene {
		return
	}
	if !peer.pos.Moving {
		viewer.peer.Send(NewMsg(UserMoved{UserID: peer.id, Position: peer.pos}, true))
		seat.sentMoveVersion = peer.moveVersion
		seat.directStopVersion = peer.moveVersion
		viewer.budget.members[peer.id] = seat
		return
	}
	if seat.full {
		viewer.peer.Send(NewMsg(UserMoved{UserID: peer.id, Position: peer.pos}, true))
		seat.sentMoveVersion = peer.moveVersion
		viewer.budget.members[peer.id] = seat
	}
}

func (s *state) scheduleViewerTick(viewer *user, delay time.Duration) {
	budget := viewer.budget
	if budget == nil || budget.timerStop != nil || s.after == nil {
		return
	}
	budget.timerGeneration++
	generation := budget.timerGeneration
	budget.timerStop = s.after(delay, func() {
		if viewer.budget == nil || viewer.budget.timerGeneration != generation {
			return
		}
		viewer.budget.timerStop = nil
		s.viewerTick(viewer, generation)
	})
}

func (s *state) cancelViewerTick(viewer *user) {
	if viewer.budget == nil {
		return
	}
	budget := viewer.budget
	budget.timerGeneration++
	if budget.timerStop != nil {
		budget.timerStop()
		budget.timerStop = nil
	}
	budget.rankTicks = 0
}

func (s *state) closeViewerBudget(viewer *user) {
	if viewer.budget == nil {
		return
	}
	s.cancelViewerTick(viewer)
	viewer.budget.members = nil
	viewer.budget = nil
}

func (s *state) viewerTick(viewer *user, generation uint64) {
	budget := viewer.budget
	if budget == nil || budget.timerGeneration != generation {
		return
	}

	peers := s.visibleViewerPeers(viewer)
	visible := make(map[int32]struct{}, len(peers))
	for _, peer := range peers {
		visible[peer.id] = struct{}{}
		if _, exists := budget.members[peer.id]; !exists {
			budget.members[peer.id] = viewerSeatState{}
		}
	}
	for id, seat := range budget.members {
		if _, exists := visible[id]; exists {
			continue
		}
		if seat.scene {
			viewer.peer.Send(NewMsg(UserLeft{UserID: id}, true))
		}
		delete(budget.members, id)
	}

	candidates := make([]viewerBudgetPeer, 0, len(peers))
	for _, peer := range peers {
		seat := budget.members[peer.id]
		candidates = append(candidates, viewerBudgetPeer{
			id: peer.id, position: peer.pos, scene: seat.scene, full: seat.full,
			sceneChangedAt: seat.sceneChangedAt, fullChangedAt: seat.fullChangedAt,
		})
	}
	origin := budget.viewportCenter
	if budget.hasOrigin {
		origin = budget.origin
	}
	limits := viewerBudgetLimitsFor(s.cfg.Viewers.FullRatePeers, s.cfg.Viewers.MaxPeers, 0)
	now := s.cfg.Clock.Now()
	selected := selectViewerBudget(origin, candidates, limits, now, defaultViewerCooldown, defaultViewerSeatMargin)
	for _, peer := range peers {
		seat := budget.members[peer.id]
		_, nextScene := selected.scene[peer.id]
		_, nextFull := selected.full[peer.id]
		if seat.scene && !nextScene {
			viewer.peer.Send(NewMsg(UserLeft{UserID: peer.id}, true))
		}
		if !seat.scene && nextScene {
			viewer.peer.Send(NewMsg(UserJoined{User: peer.view()}, true))
			seat.sentMoveVersion = peer.moveVersion
			if peer.pos.Moving && !nextFull {
				viewer.peer.Send(NewMsg(UserMoved{UserID: peer.id, Position: peer.pos}, true))
			}
		}
		if seat.scene != nextScene {
			seat.sceneChangedAt = now
		}
		if seat.full != nextFull {
			seat.fullChangedAt = now
		}
		seat.scene, seat.full = nextScene, nextFull
		budget.members[peer.id] = seat
	}

	budget.rankTicks++
	if budget.rankTicks%2 == 0 {
		s.flushViewerMoves(viewer, peers)
	}
	if !s.viewerNeedsRankTimer(viewer, peers) {
		budget.rankTicks = 0
		return
	}
	delay := viewerRerankInterval
	if budget.rankTicks == 1 {
		delay += viewerStaggerDelay(s.cfg.Viewers, viewerRerankInterval)
	}
	s.scheduleViewerTick(viewer, delay)
}

func (s *state) visibleViewerPeers(viewer *user) []*user {
	visible := make(map[*user]struct{})
	for _, zone := range viewer.listened {
		for peer := range zone.users {
			if peer != viewer {
				visible[peer] = struct{}{}
			}
		}
	}
	return sortedUsers(visible)
}

func (s *state) viewerNeedsRankTimer(viewer *user, peers []*user) bool {
	if viewer.budget == nil || len(peers) == 0 {
		return false
	}
	limits := viewerBudgetLimitsFor(s.cfg.Viewers.FullRatePeers, s.cfg.Viewers.MaxPeers, 0)
	if len(peers) <= limits.fullEnter {
		allFull := true
		for _, peer := range peers {
			if !viewer.budget.members[peer.id].full {
				allFull = false
				break
			}
		}
		if allFull {
			return false
		}
	}
	return true
}

func (s *state) flushViewerMoves(viewer *user, peers []*user) {
	if viewer.budget == nil {
		return
	}
	for _, peer := range peers {
		seat := viewer.budget.members[peer.id]
		if !seat.scene || seat.full || !peer.pos.Moving || peer.moveVersion == seat.sentMoveVersion || peer.moveVersion == seat.directStopVersion {
			continue
		}
		viewer.peer.Send(NewMsg(UserMoved{UserID: peer.id, Position: peer.pos}, true))
		seat.sentMoveVersion = peer.moveVersion
		viewer.budget.members[peer.id] = seat
	}
}

func viewerStaggerDelay(config ViewerConfig, interval time.Duration) time.Duration {
	if config.StaggerDelay != nil {
		delay := config.StaggerDelay(interval)
		return max(delay, 0)
	}
	intervalMS := interval.Milliseconds()
	span := max(int64(1), intervalMS-1)
	viewerStaggerPhase.Lock()
	viewerStaggerPhase.phase = math.Mod(viewerStaggerPhase.phase+0.6180339887498949, 1)
	phase := viewerStaggerPhase.phase
	viewerStaggerPhase.Unlock()
	offsetMS := 1 + int64(math.Floor(phase*float64(span)))
	return time.Duration(offsetMS) * time.Millisecond
}
