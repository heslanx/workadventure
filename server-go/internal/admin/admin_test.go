package admin

import (
	"bytes"
	"context"
	"os"
	"testing"

	"github.com/workadventure/workadventure/server-go/internal/config"
)

func local(t *testing.T) *Local {
	t.Helper()
	l, err := NewLocal(&config.Config{StartRoomURL: "/_/global/maps.workadventu.re/starter/map.json", OpidWokaNamePolicy: "user_input", FrontEnv: config.FrontEnv{}})
	if err != nil {
		t.Fatal(err)
	}
	return l
}

// The woka and companion lists are copies of play/src/pusher/data (go:embed cannot reach outside the module).
func TestEmbeddedDataMatchesThePusher(t *testing.T) {
	for _, name := range []string{"woka.json", "companions.json"} {
		want, err := os.ReadFile("../../../play/src/pusher/data/" + name)
		if err != nil {
			t.Skip("pusher sources not available:", err)
		}
		got, _ := os.ReadFile("data/" + name)
		if !bytes.Equal(got, want) {
			t.Errorf("internal/admin/data/%s differs from play/src/pusher/data/%s: copy it again", name, name)
		}
	}
}

func TestMemberTextures(t *testing.T) {
	l := local(t)
	m, err := l.MemberData(context.Background(), MemberQuery{Identifier: "u", PlayURI: "http://play.test/_/global/maps.test/a.json", CharacterTextureIDs: []string{"male1"}})
	if err != nil || !m.IsCharacterTexturesValid || len(m.CharacterTextures) != 1 || m.World != "http://play.test" {
		t.Fatalf("got %+v %v", m, err)
	}
	m, _ = l.MemberData(context.Background(), MemberQuery{Identifier: "u", PlayURI: "http://play.test/_/g/m", CharacterTextureIDs: []string{"nope"}, CompanionTextureID: "nope"})
	if m.IsCharacterTexturesValid || m.IsCompanionTextureValid {
		t.Fatalf("unknown textures must be invalid: %+v", m)
	}
}

func TestMapDetails(t *testing.T) {
	l := local(t)
	d, _ := l.MapDetails(context.Background(), MapQuery{PlayURI: "http://play.test/_/global/maps.test/tests/E2E/empty.json"})
	if d.Raw["mapUrl"] != "http://maps.test/tests/E2E/empty.json" {
		t.Fatalf("got %v", d)
	}
	d, _ = l.MapDetails(context.Background(), MapQuery{PlayURI: "http://play.test/"})
	if d.Raw["redirectUrl"] != "http://play.test/_/global/maps.workadventu.re/starter/map.json" {
		t.Fatalf("got %v", d)
	}
	d, _ = l.MapDetails(context.Background(), MapQuery{PlayURI: "http://play.test/nope"})
	if d.Raw["code"] != "UNSUPPORTED_URL_FORMAT" {
		t.Fatalf("got %v", d)
	}
}

func TestTheRecordButtonFollowsTheRecordingSetup(t *testing.T) {
	l := local(t)
	d, _ := l.MapDetails(context.Background(), MapQuery{PlayURI: "http://play.test/_/global/maps.test/tests/E2E/empty.json"})
	if d.Raw["recording"].(map[string]any)["buttonState"] != "hidden" {
		t.Fatal("no S3 or no LiveKit: no button")
	}
	l.cfg.RecordingConfigured = true
	d, _ = l.MapDetails(context.Background(), MapQuery{PlayURI: "http://play.test/_/global/maps.test/tests/E2E/empty.json"})
	anonymous, _ := l.MemberData(context.Background(), MemberQuery{Identifier: "u", PlayURI: "http://play.test/_/global/maps.test/a.json"})
	logged, _ := l.MemberData(context.Background(), MemberQuery{Identifier: "u", PlayURI: "http://play.test/_/global/maps.test/a.json", AccessToken: "t"})
	if d.Raw["recording"].(map[string]any)["buttonState"] != "enabled" || anonymous.CanRecord || !logged.CanRecord {
		t.Fatalf("a logged user records once S3 and LiveKit are set: %v %v %v", d.Raw["recording"], anonymous.CanRecord, logged.CanRecord)
	}
}

// ONBOARDING_URL reaches the front as the world's onboardingUrl, and is left out when unset (LocalAdmin).
func TestTheOnboardingURLIsGivenOnlyWhenSet(t *testing.T) {
	l := local(t)
	const playURI = "http://play.test/_/global/maps.test/tests/E2E/empty.json"
	d, _ := l.MapDetails(context.Background(), MapQuery{PlayURI: playURI})
	if _, ok := d.Raw["onboardingUrl"]; ok {
		t.Fatalf("no ONBOARDING_URL: no onboardingUrl, got %v", d.Raw["onboardingUrl"])
	}
	l.cfg.OnboardingURL = "https://example.com/onboarding.json"
	d, _ = l.MapDetails(context.Background(), MapQuery{PlayURI: playURI})
	if d.Raw["onboardingUrl"] != "https://example.com/onboarding.json" {
		t.Fatalf("got %v", d.Raw["onboardingUrl"])
	}
}

// The local map details carry no metatags (468cf34f8): every self-hosted world would send the stock icon.
func TestTheLocalMapDetailsCarryNoMetatags(t *testing.T) {
	d, _ := local(t).MapDetails(context.Background(), MapQuery{PlayURI: "http://play.test/_/global/maps.test/tests/E2E/empty.json"})
	if _, ok := d.Raw["metatags"]; ok || d.Metatags != nil {
		t.Fatalf("got %v", d.Raw["metatags"])
	}
}
