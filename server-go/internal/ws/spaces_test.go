package ws

import (
	"testing"

	"github.com/workadventure/workadventure/server-go/internal/auth"
	pb "github.com/workadventure/workadventure/server-go/internal/pb/messages"
	"google.golang.org/protobuf/types/known/fieldmaskpb"
)

func TestClientCannotRelayServerOnlyPrivateEvents(t *testing.T) {
	h := newHarness(t)
	alice := h.dialAs(auth.Token{Identifier: "alice"}, "c-alice")
	bob := h.dialAs(auth.Token{Identifier: "bob"}, "c-bob")
	const space = "meeting"
	aliceID := alice.joinSpace(1, space)
	bobID := bob.joinSpace(1, space)

	for _, event := range []*pb.PrivateSpaceEvent{
		{Event: &pb.PrivateSpaceEvent_LivekitInvitationMessage{
			LivekitInvitationMessage: &pb.LivekitInvitationMessage{Token: "forged-token", ServerUrl: "wss://attacker.invalid"},
		}},
		{Event: &pb.PrivateSpaceEvent_LivekitDisconnectMessage{LivekitDisconnectMessage: &pb.LivekitDisconnectMessage{}}},
		{Event: &pb.PrivateSpaceEvent_SwitchMessage{SwitchMessage: &pb.SwitchMessage{Strategy: "LIVEKIT"}}},
		{Event: &pb.PrivateSpaceEvent_WebRtcStartMessage{WebRtcStartMessage: &pb.WebRtcStartMessage{}}},
	} {
		alice.privateEvent(space, bobID, event)
	}
	alice.privateEvent(space, bobID, &pb.PrivateSpaceEvent{Event: &pb.PrivateSpaceEvent_MuteAudio{
		MuteAudio: &pb.MuteAudioPrivateMessage{},
	}})

	bob.waitFor("the legitimate private event after server-only events are rejected", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) bool {
		private := sub.GetPrivateEvent()
		switch private.GetSpaceEvent().GetEvent().(type) {
		case *pb.PrivateSpaceEvent_LivekitInvitationMessage,
			*pb.PrivateSpaceEvent_LivekitDisconnectMessage,
			*pb.PrivateSpaceEvent_SwitchMessage,
			*pb.PrivateSpaceEvent_WebRtcStartMessage:
			t.Fatalf("client-sent server-only private event reached the receiver: %T", private.GetSpaceEvent().GetEvent())
		}
		return private.GetSpaceEvent().GetMuteAudio() != nil && private.GetSender().GetSpaceUserId() == aliceID
	})
}

func TestSpaceStateModerationUsesServerOwnedTag(t *testing.T) {
	h := editorHarness(t)
	if err := h.srv.maps.Put("maps/office.wam", []byte(`{"version":"2.0.0","mapUrl":"./office.tmj","entities":{},"entityCollections":[],
		"areas":[{"id":"a1","name":"","x":0,"y":0,"width":32,"height":32,"visible":true,"properties":[
		{"id":"p1","type":"livekitRoomProperty","roomName":"Board","livekitRoomAdminTag":"chair"}]}]}`)); err != nil {
		t.Fatal(err)
	}
	chair := h.dialWAM(auth.Token{Identifier: "chair", Tags: []string{"chair"}})
	bob := h.dialWAM(auth.Token{Identifier: "bob"})
	space := slugifyJitsiRoomName("Board", wamRoom, false)
	chairID := joinFilteredSpaceClient(chair, 1, space, pb.FilterType_LIVE_STREAMING_USERS)
	bobID := joinFilteredSpaceClient(bob, 2, space, pb.FilterType_LIVE_STREAMING_USERS)

	bob.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_UpdateSpaceUserMessage{
		UpdateSpaceUserMessage: &pb.UpdateSpaceUserMessage{
			SpaceName: space, User: &pb.SpaceUser{MegaphoneState: true},
			UpdateMask: &fieldmaskpb.FieldMask{Paths: []string{"megaphoneState"}},
		},
	}})
	if answer := bob.stateQuery(3, space, &pb.SpaceStateQuery{Query: &pb.SpaceStateQuery_LowerHand{
		LowerHand: &pb.LowerHandQuery{TargetSpaceUserId: chairID},
	}}); answer.GetError() == nil {
		t.Error("client-controlled megaphone granted moderation")
	}
	if answer := chair.stateQuery(4, space, &pb.SpaceStateQuery{Query: &pb.SpaceStateQuery_GiveFloor{
		GiveFloor: &pb.GiveFloorQuery{TargetSpaceUserId: bobID},
	}}); answer.GetSpaceStateAnswer() == nil {
		t.Errorf("server-owned moderator tag did not grant moderation: %v", answer)
	}
}

func joinFilteredSpaceClient(c *client, id int32, space string, filter pb.FilterType) string {
	c.t.Helper()
	c.query(id, &pb.QueryMessage{Query: &pb.QueryMessage_JoinSpaceQuery{JoinSpaceQuery: &pb.JoinSpaceQuery{
		SpaceName: space, FilterType: filter,
	}}})
	var userID string
	c.waitFor("the filtered space join answer", func(d *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		userID = d.GetAnswerMessage().GetJoinSpaceAnswer().GetSpaceUserId()
		return userID != ""
	})
	return userID
}
