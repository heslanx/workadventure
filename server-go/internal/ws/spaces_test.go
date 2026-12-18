package ws

import (
	"strings"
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

func TestBroadcastModerationRequiresWAMRightsOrSpeakerAreaOccupancy(t *testing.T) {
	h := editorHarness(t)
	wamDoc := `{
		"version": "2.0.0",
		"mapUrl": "./office.tmj",
		"areas": [{
			"id": "podium-1",
			"name": "Podium",
			"x": 100, "y": 100, "width": 60, "height": 60,
			"properties": [{"id": "sp1", "type": "speakerMegaphone", "name": "Main Stage"}]
		}],
		"entities": {},
		"settings": {
			"megaphone": {"enabled": true, "title": "Town Hall", "scope": "ROOM", "rights": ["speaker"]}
		}
	}`
	if err := h.srv.maps.Put("maps/office.wam", []byte(wamDoc)); err != nil {
		t.Fatal(err)
	}

	// Host starts outside the podium (x: 10, y: 10).
	host := h.dialWAM(auth.Token{Identifier: "host", Tags: []string{"speaker"}})
	guest := h.dialWAM(auth.Token{Identifier: "guest"})
	moveClient(host, 10, 10)

	// 1. speakerMegaphone podium: denied outside podium even with megaphoneState=true; allowed once inside.
	const podium = "main-stage"
	joinFilteredSpaceClient(host, 1, podium, pb.FilterType_LIVE_STREAMING_USERS)
	guestID := joinFilteredSpaceClient(guest, 2, podium, pb.FilterType_LIVE_STREAMING_USERS)
	watchSpaceClient(host, podium)
	watchSpaceClient(guest, podium)

	host.send(spaceUserUpdate(podium, &pb.SpaceUser{MegaphoneState: true}, "megaphoneState"))
	host.query(10, &pb.QueryMessage{Query: &pb.QueryMessage_SpaceStateQuery{SpaceStateQuery: &pb.SpaceStateQueryFrontToPusher{
		SpaceName: podium,
		Query:     &pb.SpaceStateQuery{Query: &pb.SpaceStateQuery_GiveFloor{GiveFloor: &pb.GiveFloorQuery{TargetSpaceUserId: guestID}}},
	}}})
	host.waitFor("rejection outside podium", func(m *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		return m.GetAnswerMessage().GetId() == 10 && m.GetAnswerMessage().GetError() != nil
	})

	moveClient(host, 120, 120)
	host.query(11, &pb.QueryMessage{Query: &pb.QueryMessage_SpaceStateQuery{SpaceStateQuery: &pb.SpaceStateQueryFrontToPusher{
		SpaceName: podium,
		Query:     &pb.SpaceStateQuery{Query: &pb.SpaceStateQuery_GiveFloor{GiveFloor: &pb.GiveFloorQuery{TargetSpaceUserId: guestID}}},
	}}})
	host.waitFor("acceptance inside podium", func(m *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		return m.GetAnswerMessage().GetId() == 11 && m.GetAnswerMessage().GetError() == nil
	})

	// 2. Room megaphone: host with matching WAM right succeeds; guest without right is rejected.
	roomMega := slugify(strings.ReplaceAll(strings.TrimPrefix(wamRoom+"/megaphone-Town Hall", "http://"), "/", "-"))
	joinFilteredSpaceClient(host, 3, roomMega, pb.FilterType_LIVE_STREAMING_USERS)
	megaGuestID := joinFilteredSpaceClient(guest, 4, roomMega, pb.FilterType_LIVE_STREAMING_USERS)
	watchSpaceClient(host, roomMega)
	watchSpaceClient(guest, roomMega)

	guest.query(12, &pb.QueryMessage{Query: &pb.QueryMessage_SpaceStateQuery{SpaceStateQuery: &pb.SpaceStateQueryFrontToPusher{
		SpaceName: roomMega,
		Query:     &pb.SpaceStateQuery{Query: &pb.SpaceStateQuery_GiveFloor{GiveFloor: &pb.GiveFloorQuery{TargetSpaceUserId: megaGuestID}}},
	}}})
	guest.waitFor("guest rejected in megaphone", func(m *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		return m.GetAnswerMessage().GetId() == 12 && m.GetAnswerMessage().GetError() != nil
	})

	host.query(13, &pb.QueryMessage{Query: &pb.QueryMessage_SpaceStateQuery{SpaceStateQuery: &pb.SpaceStateQueryFrontToPusher{
		SpaceName: roomMega,
		Query:     &pb.SpaceStateQuery{Query: &pb.SpaceStateQuery_GiveFloor{GiveFloor: &pb.GiveFloorQuery{TargetSpaceUserId: megaGuestID}}},
	}}})
	host.waitFor("megaphone host accepted", func(m *pb.ServerToClientMessage, _ *pb.SubMessage) bool {
		return m.GetAnswerMessage().GetId() == 13 && m.GetAnswerMessage().GetError() == nil
	})

	// Broadcast hosting permits floor control, not participant moderation.
	host.privateEvent(roomMega, megaGuestID, &pb.PrivateSpaceEvent{Event: &pb.PrivateSpaceEvent_KickOffUser{KickOffUser: &pb.KickOffUserPrivateMessage{}}})
	host.privateEvent(roomMega, megaGuestID, &pb.PrivateSpaceEvent{Event: &pb.PrivateSpaceEvent_MuteAudio{MuteAudio: &pb.MuteAudioPrivateMessage{Force: true}}})
	guest.waitFor("host mute request", func(_ *pb.ServerToClientMessage, sub *pb.SubMessage) bool {
		if sub.GetPrivateEvent().GetSpaceEvent().GetKickOffUser() != nil {
			t.Fatal("broadcast hosting granted kick rights")
		}
		mute := sub.GetPrivateEvent().GetSpaceEvent().GetMuteAudio()
		if mute != nil && mute.GetForce() {
			t.Fatal("broadcast hosting granted forced mute rights")
		}
		return mute != nil
	})
}

func moveClient(c *client, x, y int32) {
	c.send(&pb.ClientToServerMessage{Message: &pb.ClientToServerMessage_UserMovesMessage{UserMovesMessage: &pb.UserMovesMessage{
		Position: &pb.PositionMessage{X: x, Y: y},
		Viewport: &pb.ViewportMessage{Left: 0, Top: 0, Right: 320, Bottom: 320},
	}}})
	// Barrier round-trip: a subsequent query runs after the move finishes on the room actor.
}
