package core

import (
	"math"
	"sort"
	"time"
)

const (
	defaultViewerExitRatio  = 1.2
	defaultViewerCooldown   = 1750 * time.Millisecond
	defaultViewerSeatMargin = 64.0
)

// ViewerConfig opts rooms into distance-ranked viewer admission.
type ViewerConfig struct {
	Enabled       bool
	FullRatePeers int
	MaxPeers      int
	// StaggerDelay returns the extra delay before a viewer's first periodic rank tick.
	StaggerDelay func(time.Duration) time.Duration
}

type viewerBudgetLimits struct {
	sceneEnter, sceneExit, sceneClaim int
	fullEnter, fullExit, fullClaim    int
}

func viewerBudgetLimitsFor(fullRatePeers, maxPeers int, exitRatio float64) viewerBudgetLimits {
	sceneEnter := max(maxPeers, 0)
	if exitRatio == 0 || math.IsNaN(exitRatio) {
		exitRatio = defaultViewerExitRatio
	}
	exitRatio = max(exitRatio, 1)

	sceneExit := max(sceneEnter, ceilViewerRank(sceneEnter, exitRatio))
	fullEnter := min(max(fullRatePeers, 0), sceneEnter)
	fullExit := min(max(fullEnter, ceilViewerRank(fullEnter, exitRatio)), sceneEnter)
	sceneClaim := max(fullExit, sceneEnter-(sceneExit-sceneEnter))
	fullClaim := max(0, fullEnter-(fullExit-fullEnter))
	return viewerBudgetLimits{
		sceneEnter: sceneEnter,
		sceneExit:  sceneExit,
		sceneClaim: sceneClaim,
		fullEnter:  fullEnter,
		fullExit:   fullExit,
		fullClaim:  fullClaim,
	}
}

func ceilViewerRank(count int, ratio float64) int {
	if count <= 0 {
		return 0
	}
	value := float64(count)*ratio - 1e-9
	maxInt := int(^uint(0) >> 1)
	if value >= float64(maxInt) {
		return maxInt
	}
	return int(math.Ceil(value))
}

type viewerBudgetPeer struct {
	id             int32
	position       Position
	scene, full    bool
	sceneChangedAt time.Time
	fullChangedAt  time.Time
}

type rankedViewerPeer struct {
	viewerBudgetPeer
	rank     int
	distance float64
}

func rankViewerPeers(origin Position, peers []viewerBudgetPeer, seatMargin float64) []rankedViewerPeer {
	ranked := make([]rankedViewerPeer, 0, len(peers))
	for _, peer := range peers {
		dx := float64(peer.position.X) - float64(origin.X)
		dy := float64(peer.position.Y) - float64(origin.Y)
		distance := math.Hypot(dx, dy)
		if peer.scene {
			distance -= seatMargin
		}
		ranked = append(ranked, rankedViewerPeer{viewerBudgetPeer: peer, distance: distance})
	}
	sort.Slice(ranked, func(i, j int) bool {
		if ranked[i].distance == ranked[j].distance {
			return ranked[i].id < ranked[j].id
		}
		return ranked[i].distance < ranked[j].distance
	})
	for i := range ranked {
		ranked[i].rank = i + 1
	}
	return ranked
}

type viewerBudgetSelection struct {
	scene map[int32]struct{}
	full  map[int32]struct{}
}

func selectViewerBudget(origin Position, peers []viewerBudgetPeer, limits viewerBudgetLimits, now time.Time, cooldown time.Duration, seatMargin float64) viewerBudgetSelection {
	if cooldown < 0 {
		cooldown = 0
	}
	ranked := rankViewerPeers(origin, peers, seatMargin)
	ranks := make(map[int32]int, len(ranked))
	byID := make(map[int32]viewerBudgetPeer, len(ranked))
	for _, peer := range ranked {
		ranks[peer.id] = peer.rank
		byID[peer.id] = peer.viewerBudgetPeer
	}

	scene := make(map[int32]struct{}, min(len(peers), limits.sceneEnter))
	for _, peer := range ranked {
		if peer.scene {
			scene[peer.id] = struct{}{}
		}
	}
	trimViewerSeats(scene, limits.sceneEnter, ranked)
	for _, peer := range ranked {
		if len(scene) >= limits.sceneEnter {
			break
		}
		if _, seated := scene[peer.id]; seated || peer.rank > limits.sceneEnter {
			continue
		}
		if cooledDown(now, peer.sceneChangedAt, cooldown) {
			scene[peer.id] = struct{}{}
		}
	}
	for _, entrant := range ranked {
		if len(scene) < limits.sceneEnter {
			break
		}
		if entrant.rank > limits.sceneEnter || !cooledDown(now, entrant.sceneChangedAt, cooldown) {
			continue
		}
		if _, seated := scene[entrant.id]; seated {
			continue
		}
		rankFloor := limits.sceneEnter
		if entrant.rank > limits.sceneClaim {
			rankFloor = limits.sceneExit
		}
		victim, found := farthestCooledViewerSeat(scene, ranks, byID, now, cooldown, rankFloor, false)
		if !found {
			break
		}
		delete(scene, victim)
		scene[entrant.id] = struct{}{}
	}

	full := make(map[int32]struct{}, min(len(scene), limits.fullEnter))
	for _, peer := range ranked {
		if peer.full {
			if _, inScene := scene[peer.id]; inScene {
				full[peer.id] = struct{}{}
			}
		}
	}
	trimViewerSeats(full, limits.fullEnter, ranked)
	for _, peer := range ranked {
		if len(full) >= limits.fullEnter {
			break
		}
		if peer.rank > limits.fullEnter {
			continue
		}
		if _, inScene := scene[peer.id]; !inScene {
			continue
		}
		if _, seated := full[peer.id]; seated {
			continue
		}
		if cooledDown(now, peer.fullChangedAt, cooldown) {
			full[peer.id] = struct{}{}
		}
	}
	for _, entrant := range ranked {
		if len(full) < limits.fullEnter || entrant.rank > limits.fullEnter || !cooledDown(now, entrant.fullChangedAt, cooldown) {
			continue
		}
		if _, inScene := scene[entrant.id]; !inScene {
			continue
		}
		if _, seated := full[entrant.id]; seated {
			continue
		}
		rankFloor := limits.fullEnter
		if entrant.rank > limits.fullClaim {
			rankFloor = limits.fullExit
		}
		victim, found := farthestCooledViewerSeat(full, ranks, byID, now, cooldown, rankFloor, true)
		if !found {
			break
		}
		delete(full, victim)
		full[entrant.id] = struct{}{}
	}
	return viewerBudgetSelection{scene: scene, full: full}
}

func trimViewerSeats(seats map[int32]struct{}, capacity int, ranked []rankedViewerPeer) {
	if capacity < 0 {
		capacity = 0
	}
	if len(seats) <= capacity {
		return
	}
	for i := len(ranked) - 1; i >= 0 && len(seats) > capacity; i-- {
		delete(seats, ranked[i].id)
	}
}

func farthestCooledViewerSeat(seats map[int32]struct{}, ranks map[int32]int, peers map[int32]viewerBudgetPeer, now time.Time, cooldown time.Duration, rankFloor int, full bool) (int32, bool) {
	var victim int32
	found := false
	farthestRank := rankFloor
	for id := range seats {
		rank := ranks[id]
		if rank <= farthestRank {
			continue
		}
		peer := peers[id]
		changedAt := peer.sceneChangedAt
		if full {
			changedAt = peer.fullChangedAt
		}
		if cooledDown(now, changedAt, cooldown) {
			victim = id
			found = true
			farthestRank = rank
		}
	}
	return victim, found
}

func cooledDown(now, changedAt time.Time, cooldown time.Duration) bool {
	return now.Sub(changedAt) >= cooldown
}
