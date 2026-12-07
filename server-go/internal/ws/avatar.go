package ws

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"slices"
	"sync"
	"time"
	"unicode/utf16"

	"github.com/workadventure/workadventure/server-go/internal/core"
)

const (
	avatarVariableName    = "konclui.avatar"
	avatarAckVariableName = "konclui.avatar.ack"
	avatarRequestMaxUnits = 4096
	avatarRequestIDMax    = 128
	avatarTextureMaxUnits = 256
	avatarRequestTimeout  = 8 * time.Second
)

var avatarWokaPartNames = []string{"woka", "body", "eyes", "hair", "clothes", "hat", "accessory"}

type avatarRequestPayload struct {
	RequestID  *string `json:"requestId"`
	TextureIDs any     `json:"textureIds"`
}

type avatarTextureJSON struct {
	ID  string `json:"id"`
	URL string `json:"url"`
}

type avatarCatalogPart struct {
	Collections []struct {
		Textures []avatarTextureJSON `json:"textures"`
	} `json:"collections"`
}

type avatarSessionState struct {
	mu       sync.Mutex
	version  uint64
	cancel   context.CancelFunc // the catalog lookup of the latest request: a newer request or the session's end stops it
	closed   bool
	textures []core.Texture
	hasWoka  bool
}

var avatarSessions = struct {
	sync.Mutex
	states map[*Session]*avatarSessionState
}{states: make(map[*Session]*avatarSessionState)}

// reservedAvatarVariable names the variables the server owns: the avatar request and its acknowledgement.
func reservedAvatarVariable(name string) bool {
	return name == avatarVariableName || name == avatarAckVariableName
}

// handleAvatarVariable answers a reserved avatar variable. Only the server sends an acknowledgement, so a client's
// is dropped.
func (s *Session) handleAvatarVariable(v *core.PlayerVariable) {
	if v.Name != avatarVariableName {
		return
	}

	requestID, value, ok := parseAvatarRequest(v.Value)
	if !ok {
		slog.Warn("invalid avatar update request", "room", s.info.roomID)
		return
	}
	if jsStringLength(v.Value) > avatarRequestMaxUnits || !validAvatarTextureIDs(value) {
		s.acknowledgeAvatarUpdate(requestID, nil)
		return
	}

	deadline := time.Now().Add(avatarRequestTimeout)
	state := avatarStateOf(s)
	ctx, cancel, version, ok := state.begin(s.ctx, deadline)
	if !ok {
		s.acknowledgeAvatarUpdate(requestID, nil)
		return
	}
	go func() {
		defer s.recoverPanic()
		defer cancel()

		catalog, err := s.srv.admin.WokaList(ctx, s.info.roomID, s.info.userUUID)
		textures, valid := resolveAvatarTextures(value, catalog)
		accepted := err == nil && valid && ctx.Err() == nil && time.Now().Before(deadline) && s.userID.Load() != 0
		if err != nil && !errors.Is(err, context.Canceled) { // cancelled: a newer request or the session's end
			slog.Warn("avatar catalog lookup failed", "room", s.info.roomID, "error", err)
		}
		if accepted && completeAvatarUpdate(s, state, version, textures, deadline) {
			s.acknowledgeAvatarUpdate(requestID, textures)
			return
		}
		s.acknowledgeAvatarUpdate(requestID, nil)
	}()
}

func parseAvatarRequest(raw string) (string, any, bool) {
	var request avatarRequestPayload
	if json.Unmarshal([]byte(raw), &request) != nil || request.RequestID == nil || jsStringLength(*request.RequestID) > avatarRequestIDMax {
		return "", nil, false
	}
	return *request.RequestID, request.TextureIDs, true
}

func jsStringLength(value string) int { return len(utf16.Encode([]rune(value))) }

func validAvatarTextureIDs(value any) bool {
	_, ok := avatarTextureIDs(value)
	return ok
}

func avatarTextureIDs(value any) ([]string, bool) {
	ids, ok := value.([]any)
	if !ok || len(ids) == 0 || len(ids) > 7 {
		return nil, false
	}
	seen := make(map[string]struct{}, len(ids))
	out := make([]string, len(ids))
	for i, value := range ids {
		id, ok := value.(string)
		if !ok || id == "" || jsStringLength(id) > avatarTextureMaxUnits {
			return nil, false
		}
		if _, duplicate := seen[id]; duplicate {
			return nil, false
		}
		seen[id] = struct{}{}
		out[i] = id
	}
	return out, true
}

func resolveAvatarTextures(value any, rawCatalog json.RawMessage) ([]core.Texture, bool) {
	ids, ok := avatarTextureIDs(value)
	if !ok || len(rawCatalog) == 0 {
		return nil, false
	}
	var catalog map[string]avatarCatalogPart
	if json.Unmarshal(rawCatalog, &catalog) != nil || catalog == nil {
		return nil, false
	}
	byID := make(map[string]string)
	for _, partName := range avatarWokaPartNames {
		for _, collection := range catalog[partName].Collections {
			for _, texture := range collection.Textures {
				if _, exists := byID[texture.ID]; !exists {
					byID[texture.ID] = texture.URL
				}
			}
		}
	}
	textures := make([]core.Texture, len(ids))
	for i, id := range ids {
		url, exists := byID[id]
		if !exists {
			return nil, false
		}
		textures[i] = core.Texture{ID: id, URL: url}
	}
	return textures, true
}

func avatarStateOf(s *Session) *avatarSessionState {
	avatarSessions.Lock()
	defer avatarSessions.Unlock()
	state := avatarSessions.states[s]
	if state == nil {
		state = &avatarSessionState{}
		avatarSessions.states[s] = state
	}
	return state
}

// begin starts the session's next request: it cancels the lookup of the request it supersedes, and returns the
// context of its own lookup with the version that completeAvatarUpdate checks.
func (state *avatarSessionState) begin(parent context.Context, deadline time.Time) (context.Context, context.CancelFunc, uint64, bool) {
	state.mu.Lock()
	defer state.mu.Unlock()
	if state.closed {
		return nil, nil, 0, false
	}
	if state.cancel != nil {
		state.cancel()
	}
	ctx, cancel := context.WithDeadline(parent, deadline)
	state.cancel = cancel
	state.version++
	return ctx, cancel, state.version, true
}

func completeAvatarUpdate(s *Session, state *avatarSessionState, version uint64, textures []core.Texture, deadline time.Time) bool {
	state.mu.Lock()
	defer state.mu.Unlock()
	if state.closed || state.version != version || s.ctx.Err() != nil || s.userID.Load() == 0 || !time.Now().Before(deadline) {
		return false
	}

	previous, hadPrevious := state.textures, state.hasWoka
	state.textures, state.hasWoka = slices.Clone(textures), true
	value, err := json.Marshal(avatarTextureValues(textures))
	if err != nil {
		state.textures, state.hasWoka = previous, hadPrevious
		return false
	}
	if err := s.room.SetAvatar(s.ctx, s, textures, core.PlayerVariable{
		Name: avatarVariableName, Value: string(value), Public: true, Scope: core.ScopeRoom,
	}); err != nil {
		state.textures, state.hasWoka = previous, hadPrevious
		return false
	}
	s.updateSpacesWithCharacterTextures(textures)
	return true
}

func avatarTextureValues(textures []core.Texture) []avatarTextureJSON {
	values := make([]avatarTextureJSON, len(textures))
	for i, texture := range textures {
		values[i] = avatarTextureJSON{ID: texture.ID, URL: texture.URL}
	}
	return values
}

func (s *Session) avatarTextures() []core.Texture {
	avatarSessions.Lock()
	state := avatarSessions.states[s]
	avatarSessions.Unlock()
	if state == nil {
		return coreTextures(s.info.member.CharacterTextures)
	}
	state.mu.Lock()
	defer state.mu.Unlock()
	if state.hasWoka {
		return slices.Clone(state.textures)
	}
	return coreTextures(s.info.member.CharacterTextures)
}

func clearAvatarState(s *Session) {
	avatarSessions.Lock()
	state := avatarSessions.states[s]
	delete(avatarSessions.states, s)
	avatarSessions.Unlock()
	if state != nil {
		state.mu.Lock()
		state.closed = true
		if state.cancel != nil {
			state.cancel()
		}
		state.mu.Unlock()
	}
}

func (s *Session) acknowledgeAvatarUpdate(requestID string, textures []core.Texture) {
	value, err := json.Marshal(map[string]any{"requestId": requestID})
	if err != nil {
		return
	}
	if textures != nil {
		value, err = json.Marshal(struct {
			RequestID string              `json:"requestId"`
			Textures  []avatarTextureJSON `json:"textures"`
		}{RequestID: requestID, Textures: avatarTextureValues(textures)})
		if err != nil {
			return
		}
	}
	s.Send(core.NewMsg(core.PlayerDetailsUpdated{UserID: s.userID.Load(), Details: core.PlayerDetails{
		SetVariable: &core.PlayerVariable{Name: avatarAckVariableName, Value: string(value)},
	}}, true))
}
