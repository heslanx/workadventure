package core

import "slices"

type role int

const (
	roleNone role = iota
	roleListener
	roleSpeaker
)

func roleOf(u *SpaceUser) role {
	switch {
	case u.Megaphone:
		return roleSpeaker
	case u.AttendeesState:
		return roleListener
	}
	return roleNone
}

// inFilter is the filter of the back: who takes part in the media of the space.
func (s *spaceState) inFilter(u *SpaceUser) bool {
	switch s.filter {
	case FilterLiveStreamingUsers:
		return u.Megaphone
	case FilterLiveStreamingUsersWithFeedback:
		return u.Megaphone || u.AttendeesState
	}
	return true
}

// visible says whether observer sees target in its user list. With feedback (LiveStreamingNotificationStrategy):
// speakers see speakers and listeners, everybody else sees speakers only.
func (s *spaceState) visible(observer, target *SpaceUser) bool {
	if s.filter != FilterLiveStreamingUsersWithFeedback {
		return s.inFilter(target)
	}
	t := roleOf(target)
	return t == roleSpeaker || (t == roleListener && roleOf(observer) == roleSpeaker)
}

func (s *spaceState) inFilterMember(m *spaceMember) bool { return s.inFilter(&m.user) }
func watching(m *spaceMember) bool                       { return m.watching }
func anyMember(*spaceMember) bool                        { return true }

func applied(u, from SpaceUser, paths []string) SpaceUser {
	for _, path := range paths {
		u.apply(from, path)
	}
	return u
}

// fieldValue is the value at path of u, as apply reads it.
func fieldValue(u SpaceUser, path string) any {
	switch path {
	case "microphoneState":
		return u.MicrophoneState
	case "cameraState":
		return u.CameraState
	case "screenSharingState":
		return u.ScreenSharingState
	case "megaphoneState":
		return u.Megaphone
	case "attendeesState":
		return u.AttendeesState
	case "cpuLimited":
		return u.CPULimited
	case "cameraHeld":
		return u.CameraHeld
	case "microphoneHeld":
		return u.MicrophoneHeld
	case "availabilityStatus":
		return u.AvailabilityStatus
	case "chatID":
		if u.ChatID == nil {
			return nil
		}
		return *u.ChatID
	case "showVoiceIndicator":
		return u.ShowVoiceIndicator
	case "characterTextures":
		return u.Textures
	}
	return "(not updatable)"
}

func spaceUserEqual(a, b SpaceUser) bool {
	same := func(x, y *string) bool { return (x == nil) == (y == nil) && (x == nil || *x == *y) }
	return a.AvailabilityStatus == b.AvailabilityStatus && same(a.ChatID, b.ChatID) && a.ShowVoiceIndicator == b.ShowVoiceIndicator &&
		slices.Equal(a.Textures, b.Textures) && a.CameraState == b.CameraState && a.MicrophoneState == b.MicrophoneState && a.ScreenSharingState == b.ScreenSharingState &&
		a.Megaphone == b.Megaphone && a.AttendeesState == b.AttendeesState && a.CPULimited == b.CPULimited &&
		a.CameraHeld == b.CameraHeld && a.MicrophoneHeld == b.MicrophoneHeld
}
