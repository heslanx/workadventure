package core

import (
	"reflect"
	"sort"
	"testing"
	"time"
)

func TestViewerBudgetThresholds(t *testing.T) {
	defaults := viewerBudgetLimitsFor(150, 400, 0)
	wantDefaults := viewerBudgetLimits{sceneEnter: 400, sceneExit: 480, sceneClaim: 320, fullEnter: 150, fullExit: 180, fullClaim: 120}
	if defaults != wantDefaults {
		t.Fatalf("default thresholds = %+v, want %+v", defaults, wantDefaults)
	}

	custom := viewerBudgetLimitsFor(2, 4, 1.5)
	wantCustom := viewerBudgetLimits{sceneEnter: 4, sceneExit: 6, sceneClaim: 3, fullEnter: 2, fullExit: 3, fullClaim: 1}
	if custom != wantCustom {
		t.Fatalf("custom thresholds = %+v, want %+v", custom, wantCustom)
	}

	clamped := viewerBudgetLimitsFor(8, 4, 0.5)
	wantClamped := viewerBudgetLimits{sceneEnter: 4, sceneExit: 4, sceneClaim: 4, fullEnter: 4, fullExit: 4, fullClaim: 4}
	if clamped != wantClamped {
		t.Fatalf("clamped thresholds = %+v, want %+v", clamped, wantClamped)
	}
	if zero := viewerBudgetLimitsFor(5, 0, 1.2); zero != (viewerBudgetLimits{}) {
		t.Fatalf("zero capacity thresholds = %+v", zero)
	}
}

func TestRankViewerPeersUsesSeatMarginAndNumericIDTies(t *testing.T) {
	ranked := rankViewerPeers(Position{}, []viewerBudgetPeer{
		{id: 9, position: Position{X: 40}},
		{id: 8, position: Position{X: 100}, scene: true},
		{id: 3, position: Position{X: -50}},
	}, defaultViewerSeatMargin)
	if len(ranked) != 3 || ranked[0].id != 8 || ranked[0].distance != 36 || ranked[1].id != 9 || ranked[2].id != 3 {
		t.Fatalf("adjusted distance order = %+v", ranked)
	}

	tied := rankViewerPeers(Position{}, []viewerBudgetPeer{
		{id: 12, position: Position{X: 10}},
		{id: 2, position: Position{X: -10}},
	}, defaultViewerSeatMargin)
	if tied[0].id != 2 || tied[1].id != 12 {
		t.Fatalf("equal distances were not ordered by numeric user id: %+v", tied)
	}
}

func TestViewerCooldownBoundaryIsInclusive(t *testing.T) {
	now := viewerTestTime()
	cooldown := 1750 * time.Millisecond
	if !cooledDown(now, now.Add(-cooldown), cooldown) {
		t.Fatal("a peer exactly at the cooldown boundary is not cooled down")
	}
	if cooledDown(now, now.Add(-cooldown+time.Nanosecond), cooldown) {
		t.Fatal("a peer one nanosecond inside the cooldown is cooled down")
	}
	if !cooledDown(now, now, 0) {
		t.Fatal("zero cooldown should be immediately elapsed")
	}
}

func TestSelectViewerBudgetRespectsRankAndHardCapacities(t *testing.T) {
	limits := viewerBudgetLimitsFor(1, 2, 1.2)
	peers := []viewerBudgetPeer{
		{id: 9, position: Position{X: 10}},
		{id: 4, position: Position{X: -10}},
		{id: 2, position: Position{Y: 10}},
		{id: 1, position: Position{Y: -10}},
	}
	selected := selectViewerBudget(Position{}, peers, limits, viewerTestTime(), defaultViewerCooldown, defaultViewerSeatMargin)
	if got, want := sortedIDs(selected.scene), []int32{1, 2}; !reflect.DeepEqual(got, want) {
		t.Fatalf("scene seats = %v, want closest two with numeric tie order %v", got, want)
	}
	if got, want := sortedIDs(selected.full), []int32{1}; !reflect.DeepEqual(got, want) {
		t.Fatalf("full-rate seats = %v, want %v", got, want)
	}
	if len(selected.scene) > limits.sceneEnter || len(selected.full) > limits.fullEnter {
		t.Fatalf("hard capacities exceeded: scene=%v full=%v limits=%+v", selected.scene, selected.full, limits)
	}
	for id := range selected.full {
		if _, inScene := selected.scene[id]; !inScene {
			t.Fatalf("full-rate user %d is not in the scene set", id)
		}
	}
}

func TestSelectViewerBudgetWaitsForCooldownBeforeTakingFreeSeats(t *testing.T) {
	now := viewerTestTime()
	limits := viewerBudgetLimitsFor(0, 3, 1.2)
	peers := []viewerBudgetPeer{
		{id: 50, position: Position{X: 100}, scene: true, sceneChangedAt: now.Add(-2 * time.Second)},
		{id: 1, position: Position{X: 1}, sceneChangedAt: now.Add(-defaultViewerCooldown + time.Nanosecond)},
		{id: 2, position: Position{X: 10}, sceneChangedAt: now.Add(-defaultViewerCooldown)},
	}
	selected := selectViewerBudget(Position{}, peers, limits, now, defaultViewerCooldown, defaultViewerSeatMargin)
	if got, want := sortedIDs(selected.scene), []int32{2, 50}; !reflect.DeepEqual(got, want) {
		t.Fatalf("free-seat admissions = %v, want only the cooled candidate and current member %v", got, want)
	}
}

func TestSelectViewerBudgetReplacesOnlyCooledVictims(t *testing.T) {
	now := viewerTestTime()
	limits := viewerBudgetLimitsFor(2, 4, 1.5)
	peers := []viewerBudgetPeer{
		{id: 10, position: Position{X: 65}, scene: true, full: true, sceneChangedAt: now.Add(-2 * time.Second), fullChangedAt: now.Add(-2 * time.Second)},
		{id: 20, position: Position{X: 66}, scene: true, full: true, sceneChangedAt: now.Add(-2 * time.Second), fullChangedAt: now.Add(-2 * time.Second)},
		{id: 30, position: Position{X: 67}, scene: true, sceneChangedAt: now.Add(-2 * time.Second)},
		{id: 40, position: Position{X: 68}, scene: true, sceneChangedAt: now.Add(-2 * time.Second)},
		{id: 99, position: Position{X: 0}},
	}
	selected := selectViewerBudget(Position{}, peers, limits, now, defaultViewerCooldown, defaultViewerSeatMargin)
	if got, want := sortedIDs(selected.scene), []int32{10, 20, 30, 99}; !reflect.DeepEqual(got, want) {
		t.Fatalf("scene replacement = %v, want farthest cooled victim 40 replaced by entrant 99", got)
	}
	if got, want := sortedIDs(selected.full), []int32{10, 99}; !reflect.DeepEqual(got, want) {
		t.Fatalf("full-rate replacement = %v, want farthest cooled full-rate victim 20 replaced by entrant 99", got)
	}
	for id := range selected.full {
		if _, inScene := selected.scene[id]; !inScene {
			t.Fatalf("full-rate user %d is not in scene membership", id)
		}
	}

	peers[4].sceneChangedAt = now.Add(-time.Second)
	peers[4].fullChangedAt = now.Add(-time.Second)
	blockedEntrant := selectViewerBudget(Position{}, peers, limits, now, defaultViewerCooldown, defaultViewerSeatMargin)
	if got, want := sortedIDs(blockedEntrant.scene), []int32{10, 20, 30, 40}; !reflect.DeepEqual(got, want) {
		t.Fatalf("entrant inside cooldown replaced a scene seat: got %v, want %v", got, want)
	}

	peers[4].sceneChangedAt = time.Time{}
	peers[3].sceneChangedAt = now.Add(-time.Second)
	peers[3].fullChangedAt = now.Add(-time.Second)
	blockedVictim := selectViewerBudget(Position{}, peers, limits, now, defaultViewerCooldown, defaultViewerSeatMargin)
	if got, want := sortedIDs(blockedVictim.scene), []int32{10, 20, 30, 40}; !reflect.DeepEqual(got, want) {
		t.Fatalf("uncool victim was replaced: got %v, want %v", got, want)
	}
}

func TestSelectViewerBudgetDoesNotAutomaticallyDropBeyondExitBand(t *testing.T) {
	now := viewerTestTime()
	limits := viewerBudgetLimitsFor(0, 4, 1.5)
	peers := []viewerBudgetPeer{
		{id: 1, position: Position{X: 0}, sceneChangedAt: now.Add(-time.Second)},
		{id: 2, position: Position{X: 1}, sceneChangedAt: now.Add(-time.Second)},
		{id: 3, position: Position{X: 2}, sceneChangedAt: now.Add(-time.Second)},
		{id: 4, position: Position{X: 3}, sceneChangedAt: now.Add(-time.Second)},
		{id: 10, position: Position{X: 100}, scene: true, sceneChangedAt: now.Add(-2 * time.Second)},
		{id: 20, position: Position{X: 101}, scene: true, sceneChangedAt: now.Add(-2 * time.Second)},
		{id: 30, position: Position{X: 102}, scene: true, sceneChangedAt: now.Add(-2 * time.Second)},
		{id: 40, position: Position{X: 103}, scene: true, sceneChangedAt: now.Add(-2 * time.Second)},
	}
	selected := selectViewerBudget(Position{}, peers, limits, now, defaultViewerCooldown, defaultViewerSeatMargin)
	if got, want := sortedIDs(selected.scene), []int32{10, 20, 30, 40}; !reflect.DeepEqual(got, want) {
		t.Fatalf("scene seats outside the exit band were dropped without an entrant: got %v, want %v", got, want)
	}
}

func TestSelectViewerBudgetEvictsSeatsBeyondExitBandForWaitingEntrants(t *testing.T) {
	now := viewerTestTime()
	limits := viewerBudgetLimitsFor(0, 4, 1.5)
	cooled := now.Add(-2 * time.Second)
	peers := []viewerBudgetPeer{
		{id: 1, position: Position{X: 0}, sceneChangedAt: cooled},
		{id: 2, position: Position{X: 1}, sceneChangedAt: cooled},
		{id: 3, position: Position{X: 2}, sceneChangedAt: cooled},
		{id: 4, position: Position{X: 3}, sceneChangedAt: cooled},
		{id: 5, position: Position{X: 4}, sceneChangedAt: cooled},
		{id: 6, position: Position{X: 5}, sceneChangedAt: cooled},
		{id: 10, position: Position{X: 100}, scene: true, sceneChangedAt: cooled},
		{id: 20, position: Position{X: 101}, scene: true, sceneChangedAt: cooled},
		{id: 30, position: Position{X: 102}, scene: true, sceneChangedAt: cooled},
		{id: 40, position: Position{X: 103}, scene: true, sceneChangedAt: cooled},
	}
	selected := selectViewerBudget(Position{}, peers, limits, now, defaultViewerCooldown, defaultViewerSeatMargin)
	if got, want := sortedIDs(selected.scene), []int32{1, 2, 3, 4}; !reflect.DeepEqual(got, want) {
		t.Fatalf("scene seats = %v, want all cooled entrants within sceneEnter to replace seats beyond sceneExit %v", got, want)
	}
}

func TestSelectViewerBudgetDemotesFullRateSeatsBeyondExitBandOnlyForWaitingEntrants(t *testing.T) {
	now := viewerTestTime()
	limits := viewerBudgetLimitsFor(2, 8, 1.5)
	cooled := now.Add(-2 * time.Second)
	peers := []viewerBudgetPeer{
		{id: 1, position: Position{X: 0}, scene: true, sceneChangedAt: cooled, fullChangedAt: now.Add(-time.Second)},
		{id: 2, position: Position{X: 1}, scene: true, sceneChangedAt: cooled, fullChangedAt: now.Add(-time.Second)},
		{id: 3, position: Position{X: 2}, scene: true, sceneChangedAt: cooled, fullChangedAt: cooled},
		{id: 4, position: Position{X: 3}, scene: true, sceneChangedAt: cooled, fullChangedAt: cooled},
		{id: 10, position: Position{X: 100}, scene: true, full: true, sceneChangedAt: cooled, fullChangedAt: cooled},
		{id: 20, position: Position{X: 101}, scene: true, full: true, sceneChangedAt: cooled, fullChangedAt: cooled},
	}
	noWait := selectViewerBudget(Position{}, peers, limits, now, defaultViewerCooldown, defaultViewerSeatMargin)
	if got, want := sortedIDs(noWait.full), []int32{10, 20}; !reflect.DeepEqual(got, want) {
		t.Fatalf("full-rate seats = %v, want %v kept while all eligible entrants are still cooling down", got, want)
	}

	peers[0].fullChangedAt = cooled
	selected := selectViewerBudget(Position{}, peers, limits, now, defaultViewerCooldown, defaultViewerSeatMargin)
	if got, want := sortedIDs(selected.full), []int32{1, 10}; !reflect.DeepEqual(got, want) {
		t.Fatalf("full-rate seats = %v, want the farthest seat beyond the exit band demoted for the waiting entrant %v", got, want)
	}
	if got, want := sortedIDs(selected.scene), []int32{1, 2, 3, 4, 10, 20}; !reflect.DeepEqual(got, want) {
		t.Fatalf("scene seats = %v, want demotion to keep scene membership %v", got, want)
	}
}

func TestSelectViewerBudgetDemotesPastFullExitForWaitingEntrantWithZeroClaim(t *testing.T) {
	now := viewerTestTime()
	cooled := now.Add(-2 * time.Second)
	limits := viewerBudgetLimitsFor(1, 8, 0)
	if limits.fullClaim != 0 {
		t.Fatalf("full claim rank = %d, want 0", limits.fullClaim)
	}
	peers := make([]viewerBudgetPeer, 8)
	for rank := 1; rank <= 8; rank++ {
		peers[rank-1] = viewerBudgetPeer{
			id: int32(rank), position: Position{X: int32(rank)}, scene: true,
			sceneChangedAt: cooled, fullChangedAt: cooled,
			full: rank == 8,
		}
	}

	selected := selectViewerBudget(Position{}, peers, limits, now, defaultViewerCooldown, 0)
	if got, want := sortedIDs(selected.full), []int32{1}; !reflect.DeepEqual(got, want) {
		t.Fatalf("full-rate seats = %v, want the rank-8 seat beyond fullExit demoted for the closer rank-1 entrant %v", got, want)
	}
}

func TestSelectViewerBudgetAdmitsEntrantsPastSceneClaimWhenVictimsArePastExit(t *testing.T) {
	now := viewerTestTime()
	cooled := now.Add(-2 * time.Second)
	limits := viewerBudgetLimitsFor(0, 8, 0)
	if limits.sceneClaim != 6 || limits.sceneExit != 10 {
		t.Fatalf("scene thresholds = %+v, want claim=6 and exit=10", limits)
	}
	idsByRank := []int32{1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 9, 10}
	peers := make([]viewerBudgetPeer, len(idsByRank))
	for rank, id := range idsByRank {
		peerRank := rank + 1
		peers[rank] = viewerBudgetPeer{
			id: id, position: Position{X: int32(peerRank)},
			scene: peerRank <= 6 || peerRank >= 11, sceneChangedAt: cooled,
		}
	}

	selected := selectViewerBudget(Position{}, peers, limits, now, defaultViewerCooldown, 0)
	if got, want := sortedIDs(selected.scene), []int32{1, 2, 3, 4, 5, 6, 7, 8}; !reflect.DeepEqual(got, want) {
		t.Fatalf("scene seats = %v, want users 9/10 beyond sceneExit replaced by closer waiting users 7/8 %v", got, want)
	}
}

func TestSelectViewerBudgetKeepsRanksNineAndTenInsideSceneExitBand(t *testing.T) {
	now := viewerTestTime()
	cooled := now.Add(-2 * time.Second)
	limits := viewerBudgetLimitsFor(0, 8, 0)
	peers := make([]viewerBudgetPeer, 10)
	for rank := 1; rank <= 10; rank++ {
		peers[rank-1] = viewerBudgetPeer{
			id: int32(rank), position: Position{X: int32(rank)},
			scene: rank <= 6 || rank >= 9, sceneChangedAt: cooled,
		}
	}

	selected := selectViewerBudget(Position{}, peers, limits, now, defaultViewerCooldown, 0)
	if got, want := sortedIDs(selected.scene), []int32{1, 2, 3, 4, 5, 6, 9, 10}; !reflect.DeepEqual(got, want) {
		t.Fatalf("scene seats = %v, want ranks 9/10 inside sceneExit protected from waiting ranks 7/8 %v", got, want)
	}
}

func viewerTestTime() time.Time { return time.Date(2026, 12, 6, 12, 0, 0, 0, time.UTC) }

func sortedIDs(set map[int32]struct{}) []int32 {
	ids := make([]int32, 0, len(set))
	for id := range set {
		ids = append(ids, id)
	}
	sort.Slice(ids, func(i, j int) bool { return ids[i] < ids[j] })
	return ids
}
