package core

import (
	"testing"

	"github.com/prometheus/client_golang/prometheus"
	dto "github.com/prometheus/client_model/go"

	"github.com/workadventure/workadventure/server-go/internal/metrics"
)

func TestRoomGroupMetricsFollowCreationAndBurst(t *testing.T) {
	const room = "metrics-room-group-lifecycle"
	before := roomCounter(t, "workadventure_counter_groups_per_room", room)
	r := NewRoom(room, cfg)
	defer r.Stop()
	alice := join(t, r, "alice", at(100, 100), wholeMap)
	bob := join(t, r, "bob", at(120, 100), wholeMap)
	if st := sync_(t, r); st.Groups != 1 {
		t.Fatalf("expected one group, got %+v", st)
	}
	if got := roomGauge(t, "workadventure_nb_groups_per_room", room); got != 1 {
		t.Fatalf("group gauge after creation = %v, want 1", got)
	}

	if err := r.Move(ctx, bob, at(900, 900), nil); err != nil {
		t.Fatal(err)
	}
	if st := sync_(t, r); st.Groups != 0 {
		t.Fatalf("group should burst, got %+v", st)
	}
	if _, exists := roomMetric(t, "workadventure_nb_groups_per_room", room); exists {
		t.Fatal("group gauge label remained after the group burst")
	}
	if got := roomCounter(t, "workadventure_counter_groups_per_room", room); got != before+1 {
		t.Fatalf("group creation counter = %v, want %v after burst", got, before+1)
	}

	_ = r.Leave(ctx, alice)
	_ = r.Leave(ctx, bob)
	sync_(t, r)
	metrics.ClearGroups(room)
}

func roomGauge(t *testing.T, familyName, room string) float64 {
	t.Helper()
	metric, exists := roomMetric(t, familyName, room)
	if !exists {
		t.Fatalf("metric %s has no room=%q sample", familyName, room)
	}
	return metric.GetGauge().GetValue()
}

func roomCounter(t *testing.T, familyName, room string) float64 {
	t.Helper()
	metric, exists := roomMetric(t, familyName, room)
	if !exists {
		return 0
	}
	return metric.GetCounter().GetValue()
}

func roomMetric(t *testing.T, familyName, room string) (*dto.Metric, bool) {
	t.Helper()
	families, err := prometheus.DefaultGatherer.Gather()
	if err != nil {
		t.Fatal(err)
	}
	for _, family := range families {
		if family.GetName() != familyName {
			continue
		}
		for _, metric := range family.Metric {
			for _, label := range metric.Label {
				if label.GetName() == "room" && label.GetValue() == room {
					return metric, true
				}
			}
		}
	}
	return nil, false
}
