package metrics

import (
	"sync"
	"testing"

	"github.com/prometheus/client_golang/prometheus"
	dto "github.com/prometheus/client_model/go"
)

func TestClientLifecycleUpdatesSocketsAndRemovesEmptyRoomLabel(t *testing.T) {
	const room = "metrics-test-client-lifecycle"
	before := gaugeValue(t, Sockets)
	ClientJoined(room)
	ClientJoined(room)
	if got := gaugeValue(t, Sockets); got != before+2 {
		t.Fatalf("socket gauge after two joins = %v, want %v", got, before+2)
	}
	if got := labeledGauge(t, "workadventure_nb_clients_per_room", "room", room); got != 2 {
		t.Fatalf("client gauge after two joins = %v, want 2", got)
	}

	ClientLeft(room)
	if got := gaugeValue(t, Sockets); got != before+1 {
		t.Fatalf("socket gauge after one leave = %v, want %v", got, before+1)
	}
	if got := labeledGauge(t, "workadventure_nb_clients_per_room", "room", room); got != 1 {
		t.Fatalf("client gauge after one leave = %v, want 1", got)
	}

	ClientLeft(room)
	ClientLeft(room)
	if got := gaugeValue(t, Sockets); got != before {
		t.Fatalf("socket gauge after all leaves = %v, want %v", got, before)
	}
	if _, exists := labeledMetric(t, "workadventure_nb_clients_per_room", "room", room); exists {
		t.Fatal("empty room client label was not removed")
	}
}

func TestGroupLifecycleCounterAndGauge(t *testing.T) {
	const room = "metrics-test-group-lifecycle"
	gauge := OpenGroupGauge(room)
	t.Cleanup(gauge.Clear)
	counter := groupsCreated.WithLabelValues(room)
	before := counted(counter)

	gauge.Added()
	gauge.Added()
	if got := labeledGauge(t, "workadventure_nb_groups_per_room", "room", room); got != 2 {
		t.Fatalf("group gauge after two additions = %v, want 2", got)
	}
	if got := counted(counter); got != before+2 {
		t.Fatalf("group counter = %v, want %v", got, before+2)
	}

	gauge.Left()
	if got := labeledGauge(t, "workadventure_nb_groups_per_room", "room", room); got != 1 {
		t.Fatalf("group gauge after one removal = %v, want 1", got)
	}
	gauge.Left()
	if _, exists := labeledMetric(t, "workadventure_nb_groups_per_room", "room", room); exists {
		t.Fatal("empty room group label was not removed")
	}
	if got := counted(counter); got != before+2 {
		t.Fatalf("group counter decreased on removal: %v", got)
	}

	gauge.Added()
	gauge.Clear()
	if _, exists := labeledMetric(t, "workadventure_nb_groups_per_room", "room", room); exists {
		t.Fatal("discarded room group label was not removed")
	}
	if got := counted(counter); got != before+3 {
		t.Fatalf("clearing a room changed the group counter: %v", got)
	}
}

func TestPusherMetricNamesTypesAndLabels(t *testing.T) {
	const room = "metrics-test-families"
	gauge := OpenGroupGauge(room)
	beforeMoving := gaugeValue(t, MovingSockets)
	beforeDropped := counted(DroppedMoves)
	ClientJoined(room)
	gauge.Added()
	DroppedMove()
	MovingSocketStarted()
	t.Cleanup(func() {
		ClientLeft(room)
		gauge.Left()
		gauge.Clear()
		MovingSocketStopped()
	})

	expected := map[string]dto.MetricType{
		"workadventure_nb_sockets":                      dto.MetricType_GAUGE,
		"workadventure_nb_clients_per_room":             dto.MetricType_GAUGE,
		"workadventure_counter_groups_per_room":         dto.MetricType_COUNTER,
		"workadventure_nb_groups_per_room":              dto.MetricType_GAUGE,
		"workadventure_nb_spaces":                       dto.MetricType_GAUGE,
		"workadventure_counter_dropped_moves":           dto.MetricType_COUNTER,
		"workadventure_pusher_moving_sockets":           dto.MetricType_GAUGE,
		"workadventure_pusher_sub_messages_total":       dto.MetricType_COUNTER,
		"workadventure_pusher_sub_messages_bytes_total": dto.MetricType_COUNTER,
	}
	SubMessageSent("metrics-test-families", 1)
	families := gatherFamilies(t)
	for name, wantType := range expected {
		family := families[name]
		if family == nil {
			t.Errorf("metric %s is not registered", name)
			continue
		}
		if family.GetType() != wantType {
			t.Errorf("metric %s has type %v, want %v", name, family.GetType(), wantType)
		}
	}
	for _, name := range []string{"workadventure_nb_clients_per_room", "workadventure_counter_groups_per_room", "workadventure_nb_groups_per_room"} {
		metric, exists := labeledMetric(t, name, "room", room)
		if !exists {
			t.Errorf("metric %s has no room label %q", name, room)
			continue
		}
		if len(metric.Label) != 1 || metric.Label[0].GetName() != "room" {
			t.Errorf("metric %s labels = %v, want only room", name, metric.Label)
		}
	}
	if got := gaugeValue(t, MovingSockets); got != beforeMoving+1 {
		t.Fatalf("moving sockets gauge = %v, want %v", got, beforeMoving+1)
	}
	if got := counted(DroppedMoves); got != beforeDropped+1 {
		t.Fatalf("dropped moves counter = %v, want %v", got, beforeDropped+1)
	}
}

func TestSubMessageCountersTrackTypeAndEncodedBytes(t *testing.T) {
	const typ = "metrics-test-userMovedMessage"
	beforeCount := counted(SubMessagesTotal.WithLabelValues(typ))
	beforeBytes := counted(SubMessagesBytesTotal.WithLabelValues(typ))

	SubMessageSent(typ, 17)
	SubMessageSent(typ, 23)

	if got := counted(SubMessagesTotal.WithLabelValues(typ)); got != beforeCount+2 {
		t.Fatalf("sub-message count = %v, want %v", got, beforeCount+2)
	}
	if got := counted(SubMessagesBytesTotal.WithLabelValues(typ)); got != beforeBytes+40 {
		t.Fatalf("sub-message bytes = %v, want %v", got, beforeBytes+40)
	}
	for _, name := range []string{"workadventure_pusher_sub_messages_total", "workadventure_pusher_sub_messages_bytes_total"} {
		if _, exists := labeledMetric(t, name, "type", typ); !exists {
			t.Errorf("metric %s has no type label %q", name, typ)
		}
	}
}

func TestClientAndGroupLifecycleHelpersAreConcurrent(t *testing.T) {
	const room = "metrics-test-concurrent-lifecycle"
	const clients = 32
	gauge := OpenGroupGauge(room)
	t.Cleanup(gauge.Clear)
	beforeSockets := gaugeValue(t, Sockets)
	beforeGroups := counted(groupsCreated.WithLabelValues(room))
	var wg sync.WaitGroup
	for range clients {
		wg.Add(1)
		go func() {
			defer wg.Done()
			ClientJoined(room)
			gauge.Added()
		}()
	}
	wg.Wait()
	if got := gaugeValue(t, Sockets); got != beforeSockets+clients {
		t.Fatalf("concurrent socket joins = %v, want %v", got, beforeSockets+clients)
	}
	if got := labeledGauge(t, "workadventure_nb_groups_per_room", "room", room); got != clients {
		t.Fatalf("concurrent group additions = %v, want %d", got, clients)
	}
	if got := counted(groupsCreated.WithLabelValues(room)); got != beforeGroups+clients {
		t.Fatalf("concurrent group counter = %v, want %v", got, beforeGroups+clients)
	}

	for range clients {
		wg.Add(1)
		go func() {
			defer wg.Done()
			ClientLeft(room)
			gauge.Left()
		}()
	}
	wg.Wait()
	if got := gaugeValue(t, Sockets); got != beforeSockets {
		t.Fatalf("concurrent socket leaves = %v, want %v", got, beforeSockets)
	}
	if _, exists := labeledMetric(t, "workadventure_nb_groups_per_room", "room", room); exists {
		t.Fatal("concurrent group removals left a room label")
	}
}

func gatherFamilies(t *testing.T) map[string]*dto.MetricFamily {
	t.Helper()
	families, err := prometheus.DefaultGatherer.Gather()
	if err != nil {
		t.Fatal(err)
	}
	byName := make(map[string]*dto.MetricFamily, len(families))
	for _, family := range families {
		byName[family.GetName()] = family
	}
	return byName
}

func labeledMetric(t *testing.T, familyName, labelName, labelValue string) (*dto.Metric, bool) {
	t.Helper()
	family := gatherFamilies(t)[familyName]
	if family == nil {
		return nil, false
	}
	for _, metric := range family.Metric {
		for _, label := range metric.Label {
			if label.GetName() == labelName && label.GetValue() == labelValue {
				return metric, true
			}
		}
	}
	return nil, false
}

func labeledGauge(t *testing.T, familyName, labelName, labelValue string) float64 {
	t.Helper()
	metric, exists := labeledMetric(t, familyName, labelName, labelValue)
	if !exists {
		t.Fatalf("metric %s has no %s=%q sample", familyName, labelName, labelValue)
	}
	return metric.GetGauge().GetValue()
}

func gaugeValue(t *testing.T, gauge prometheus.Gauge) float64 {
	t.Helper()
	var metric dto.Metric
	if err := gauge.Write(&metric); err != nil {
		t.Fatal(err)
	}
	return metric.GetGauge().GetValue()
}
