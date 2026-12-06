package core

import (
	"encoding/json"
	"testing"
)

func TestClientMegaphoneDoesNotGrantFloorModeration(t *testing.T) {
	sp := NewSpace(SpaceKey{"http://play.test", "stage"})
	defer sp.Stop()

	speaker, listener := &recorder{}, &recorder{}
	joinFiltered(t, sp, speaker, SpaceUser{ID: "speaker", Name: "Speaker"}, FilterLiveStreamingUsers)
	joinFiltered(t, sp, listener, SpaceUser{ID: "listener", Name: "Listener"}, FilterLiveStreamingUsers)
	_ = sp.UpdateUser(ctx, "speaker", megaphone(true), []string{"megaphoneState"})

	if err := query(t, sp, "speaker", GiveFloor{Target: "listener"}); err == nil {
		t.Fatal("client-controlled megaphone granted floor moderation")
	}
}

func TestClientMegaphoneDoesNotGrantQuestionModeration(t *testing.T) {
	sp := NewSpace(SpaceKey{"http://play.test", "questions"})
	defer sp.Stop()

	author, speaker := &recorder{}, &recorder{}
	joinSpace(t, sp, author, "author")
	joinSpace(t, sp, speaker, "speaker")
	if err := query(t, sp, "author", AskQuestion{Body: "Why?"}); err != nil {
		t.Fatal(err)
	}
	questionID := questionIDFromPatch(t, lastPatch(t, author))
	_ = sp.UpdateUser(ctx, "speaker", megaphone(true), []string{"megaphoneState"})

	if err := query(t, sp, "speaker", AnswerQuestion{QuestionID: questionID}); err == nil {
		t.Fatal("client-controlled megaphone granted question moderation")
	}
}

func TestAllUsersCannotModerateAnotherMembersFloor(t *testing.T) {
	sp := NewSpace(SpaceKey{"http://play.test", "proximity"})
	defer sp.Stop()

	joinSpace(t, sp, &recorder{}, "target")
	joinSpace(t, sp, &recorder{}, "member")
	if err := query(t, sp, "target", RaiseHand{Raised: true}); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name  string
		query any
	}{
		{name: "lower hand", query: LowerHand{Target: "target"}},
		{name: "give floor", query: GiveFloor{Target: "target"}},
		{name: "revoke floor", query: RevokeFloor{Target: "target"}},
	} {
		if err := query(t, sp, "member", tc.query); err == nil {
			t.Errorf("non-moderator query %q was allowed in an ALL_USERS space", tc.name)
		}
	}
}

func questionIDFromPatch(t *testing.T, patch string) string {
	t.Helper()
	var operations []struct {
		Path  string                     `json:"path"`
		Value map[string]json.RawMessage `json:"value"`
	}
	if err := json.Unmarshal([]byte(patch), &operations); err != nil {
		t.Fatal(err)
	}
	for _, operation := range operations {
		if operation.Path == "/questions" {
			for id := range operation.Value {
				return id
			}
		}
	}
	t.Fatalf("question was not present in state patch: %s", patch)
	return ""
}
