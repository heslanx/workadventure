package ws

import (
	"testing"
	"time"

	"github.com/workadventure/workadventure/server-go/internal/auth"
	"github.com/workadventure/workadventure/server-go/internal/core"
	pb "github.com/workadventure/workadventure/server-go/internal/pb/messages"
	"google.golang.org/protobuf/proto"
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

func TestSpaceUserUpdatePayloadContainsOnlyMaskedFields(t *testing.T) {
	user := core.SpaceUser{
		ID: "room_7", Name: "private-name", PlayURI: "https://private.test/room", Color: "#ffffff",
		Textures: []core.Texture{{ID: "private-texture", URL: "https://private.test/texture.png"}}, IsLogged: true,
		AvailabilityStatus: core.StatusBusy, CameraState: true, MicrophoneState: true, ScreenSharingState: true,
		Megaphone: true, ShowVoiceIndicator: true, AttendeesState: true, CPULimited: true, CameraHeld: true, MicrophoneHeld: true,
	}
	got := spaceSubMessage(core.SpaceUserUpdated{Space: "meeting", User: user, Mask: []string{"cameraState"}}).GetUpdateSpaceUserMessage()
	want := &pb.SpaceUser{SpaceUserId: "room_7", CameraState: true}
	if !proto.Equal(got.GetUser(), want) || !proto.Equal(got.GetUpdateMask(), &fieldmaskpb.FieldMask{Paths: []string{"cameraState"}}) {
		t.Fatalf("an update includes its id and masked fields only, got user %v with mask %v", got.GetUser(), got.GetUpdateMask())
	}
}

func TestClientSpaceUserUpdatesIgnoreMissingAndReadOnlyFields(t *testing.T) {
	h := newHarness(t)
	alice := h.dialAs(auth.Token{Identifier: "alice"}, "c-alice")
	bob := h.dialAs(auth.Token{Identifier: "bob"}, "c-bob")
	const space = "meeting"
	alice.joinSpace(1, space)
	bobID := bob.joinSpace(1, space)
	watchSpaceClient(alice, space)
	alice.waitFor("the initial space user list", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) bool {
		return sub.GetInitSpaceUsersMessage() != nil
	})

	bob.send(spaceUserUpdate(space, &pb.SpaceUser{CameraState: true}, "cameraState"))
	alice.waitFor("bob's camera state", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) bool {
		update := sub.GetUpdateSpaceUserMessage()
		return update.GetUser().GetSpaceUserId() == bobID && update.GetUser().GetCameraState()
	})

	bob.send(spaceUserUpdate(space, nil, "cameraState"))
	charlie := h.dialAs(auth.Token{Identifier: "charlie"}, "c-charlie")
	charlie.joinSpace(1, space)
	watchSpaceClient(charlie, space)
	initial := expect(charlie, 3*time.Second, "space users with the unchanged camera state", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) (*pb.InitSpaceUsersMessage, bool) {
		users := sub.GetInitSpaceUsersMessage()
		return users, users != nil
	})
	found := false
	for _, user := range initial.GetUsers() {
		if user.GetSpaceUserId() == bobID {
			found = user.GetCameraState() && user.GetName() == "bot"
		}
	}
	if !found {
		t.Fatalf("an absent user payload must not clear the camera or change server-owned fields: %+v", initial.GetUsers())
	}

	bob.send(spaceUserUpdate(space, &pb.SpaceUser{Name: "forged", CameraState: false, CharacterTextures: []*pb.CharacterTextureMessage{{Id: "forged"}}}, "cameraState", "name", "characterTextures"))
	update := expect(charlie, 3*time.Second, "the camera update with a filtered mask", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) (*pb.UpdateSpaceUserPusherToFrontMessage, bool) {
		value := sub.GetUpdateSpaceUserMessage()
		return value, value.GetUser().GetSpaceUserId() == bobID
	})
	if !proto.Equal(update.GetUpdateMask(), &fieldmaskpb.FieldMask{Paths: []string{"cameraState"}}) || update.GetUser().GetCameraState() ||
		update.GetUser().GetName() != "" || len(update.GetUser().GetCharacterTextures()) != 0 {
		t.Fatalf("the client may update only cameraState, got user %v and mask %v", update.GetUser(), update.GetUpdateMask())
	}
}

func watchSpaceClient(c *client, space string) {
	c.t.Helper()
	c.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_AddSpaceFilterMessage{AddSpaceFilterMessage: &pb.AddSpaceFilterMessage{
		SpaceFilterMessage: &pb.SpaceFilterMessage{SpaceName: space},
	}}})
}

func spaceUserUpdate(space string, user *pb.SpaceUser, paths ...string) *pb.ClientToServerMessage {
	return &pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_UpdateSpaceUserMessage{UpdateSpaceUserMessage: &pb.UpdateSpaceUserMessage{
		SpaceName: space, User: user, UpdateMask: &fieldmaskpb.FieldMask{Paths: paths},
	}}}
}
