package ws

import (
	"context"
	"errors"
	"fmt"
	"github.com/workadventure/workadventure/server-go/internal/analytics"
	"github.com/workadventure/workadventure/server-go/internal/mapedit"
	"github.com/workadventure/workadventure/server-go/internal/mapstorage"
	"github.com/workadventure/workadventure/server-go/internal/matrix"
	"github.com/workadventure/workadventure/server-go/internal/netguard"
	"github.com/workadventure/workadventure/server-go/internal/store"
	"log/slog"
	"math"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/coder/websocket"
	"google.golang.org/protobuf/proto"

	"github.com/workadventure/workadventure/server-go/internal/admin"
	"github.com/workadventure/workadventure/server-go/internal/auth"
	"github.com/workadventure/workadventure/server-go/internal/config"
	"github.com/workadventure/workadventure/server-go/internal/core"
	pb "github.com/workadventure/workadventure/server-go/internal/pb/messages"
	"github.com/workadventure/workadventure/server-go/internal/registry"
	"github.com/workadventure/workadventure/server-go/internal/s3"
)

// Server handles /ws/room (IoSocketController + PusherRoomSocketController).
type Server struct {
	cfg          *config.Config
	resumeBudget resumeBudget
	auth         *auth.Manager
	admin        admin.Admin
	rooms        *registry.Refs[string, *core.Room]
	spaces       *registry.Refs[core.SpaceKey, *core.Space]
	retained     *registry.Map[string, *Session] // by connectionId, for transport resumes
	maps         *mapstorage.Store
	edits        *mapedit.Queue // the map editor's commands, one map at a time, off the rooms
	roomMaps     sync.Map       // room URL -> roomMap
	sessions     sync.Map       // the open sessions (*Session), for what concerns a whole world
	pingInterval time.Duration  // transportPingInterval
	vars         store.Hash     // room and player variables
	varWriter    *store.Writer  // writes to vars, in order, off the rooms
	apiVersion   string
	analytics    *analytics.Queue // nil without an admin
	matrix       *matrix.Client   // nil without Matrix (matrix.go)
	recordings   *s3.Client       // the recordings' bucket; nil: recording is not available (recordings.go)
}

// Deps is what the WebSocket server works with.
type Deps struct {
	Auth       *auth.Manager
	Admin      admin.Admin
	Rooms      *registry.Refs[string, *core.Room]
	Spaces     *registry.Refs[core.SpaceKey, *core.Space]
	Maps       *mapstorage.Store
	Vars       store.Hash // room and player variables: Redis, or memory
	APIVersion string     // the protocol hash the front must carry
	Analytics  *analytics.Queue
	Matrix     *matrix.Client
	Recordings *s3.Client
}

func NewServer(cfg *config.Config, d Deps) *Server {
	srv := &Server{pingInterval: transportPingInterval, cfg: cfg, auth: d.Auth, admin: d.Admin, rooms: d.Rooms, spaces: d.Spaces,
		retained: registry.New[string, *Session](), maps: d.Maps, edits: mapedit.NewQueue(), vars: d.Vars, varWriter: store.NewWriter(d.Vars),
		apiVersion: d.APIVersion, analytics: d.Analytics, matrix: d.Matrix, recordings: d.Recordings}
	d.Maps.Changed = srv.MapChanged // the files replaced from map-storage's HTTP API reach their rooms
	srv.resumeBudget.max = cfg.ResumeBufferBudget
	if srv.resumeBudget.max <= 0 {
		srv.resumeBudget.max = math.MaxInt64 // no budget
	}
	return srv
}

func acceptOptions(protocol string) *websocket.AcceptOptions {
	o := &websocket.AcceptOptions{
		// The token travels in Sec-WebSocket-Protocol, not in a cookie: a cross-site page cannot ride on it, so
		// there is no origin to check (uWebSockets.js did not check it either).
		InsecureSkipVerify: true,
		CompressionMode:    websocket.CompressionDisabled,
	}
	for _, p := range strings.Split(protocol, ",") {
		if p = strings.TrimSpace(p); p != "" {
			o.Subprotocols = append(o.Subprotocols, p)
		}
	}
	return o
}

func (srv *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	token := r.Header.Get("Sec-WebSocket-Protocol")
	var (
		hasResume   bool
		resumeNonce uint32
		rejectNonce uint32 = 1
	)
	if raw := q.Get("lastReceivedNonce"); raw != "" {
		last, ok := parseNonce(raw)
		if !ok {
			srv.reject(w, r, token, 1, internalError(fmt.Sprintf("Parameter lastReceivedNonce: Expected nonnegative integer, received %s", raw)))
			return
		}
		hasResume, resumeNonce = true, last
		if resumeNonce < math.MaxUint32 {
			rejectNonce = resumeNonce + 1
		} else {
			rejectNonce = math.MaxUint32
		}
	}
	if problems := validateQuery(q); problems != "" {
		srv.reject(w, r, token, rejectNonce, errorScreen(errorScreenData{Type: "error", Code: "WS_BAD_REQUEST", Title: "400 Bad Request",
			Subtitle: "Something wrong happened while connecting!", Details: problems}))
		return
	}
	if hasResume {
		// The fast path skips every check: only for the token and the room of a session still alive
		// (canReplaceTransportWithoutUpgrade). A session being destroyed gets the checks, then the refusal below.
		if s, ok := srv.retained.Get(q.Get("connectionId")); ok && !s.t.ending() && s.info.token == token && s.info.roomID == q.Get("roomId") {
			conn, err := websocket.Accept(w, r, acceptOptions(token))
			if err != nil {
				return
			}
			s.resume(conn, resumeNonce)
			return
		}
	}

	if q.Get("version") != srv.apiVersion {
		srv.reject(w, r, token, rejectNonce, errorScreen(errorScreenData{Type: "retry", Code: "NEW_VERSION", Title: "Please refresh",
			Subtitle: "New version available", Image: "/resources/icons/new_version.png", OmitImageLogo: true,
			Details:     "A new version is available. Please refresh your window",
			ButtonTitle: "Refresh", CanRetryManual: true, TimeToRetry: 999999}))
		return
	}

	var tok auth.Token
	if token != "" {
		var err error
		if tok, err = srv.auth.Verify(token); err != nil {
			srv.reject(w, r, token, rejectNonce, &pb.ServerToClientMessage{Message: &pb.ServerToClientMessage_TokenExpiredMessage{TokenExpiredMessage: &pb.TokenExpiredMessage{}}})
			return
		}
	} else if srv.cfg.DisableAnonymous {
		srv.reject(w, r, token, rejectNonce, internalError("Expecting token"))
		return
	}

	member, err := srv.admin.MemberData(r.Context(), admin.MemberQuery{
		Identifier: tok.Identifier, AccessToken: tok.AccessToken, PlayURI: q.Get("roomId"),
		IPAddress: netguard.ClientIP(r, srv.cfg.TrustedProxies), CharacterTextureIDs: q["characterTextureIds"], CompanionTextureID: q.Get("companionTextureId"),
		Locale: r.Header.Get("Accept-Language"), Tags: tok.Tags, ChatID: q.Get("chatID"),
	})
	var refused *admin.Refusal
	if errors.As(err, &refused) {
		srv.reject(w, r, token, rejectNonce, errorScreenOf(refused.Data))
		return
	}
	if err != nil {
		slog.Info("access not granted", "user", tok.Identifier, "room", q.Get("roomId"), "error", err)
		srv.reject(w, r, token, rejectNonce, internalError("User cannot access this world"))
		return
	}
	if !member.IsCharacterTexturesValid {
		srv.reject(w, r, token, rejectNonce, &pb.ServerToClientMessage{Message: &pb.ServerToClientMessage_InvalidCharacterTextureMessage{
			InvalidCharacterTextureMessage: &pb.InvalidCharacterTextureMessage{Message: "Invalid character textures"}}})
		return
	}
	if !member.IsCompanionTextureValid {
		srv.reject(w, r, token, rejectNonce, &pb.ServerToClientMessage{Message: &pb.ServerToClientMessage_InvalidCompanionTextureMessage{
			InvalidCompanionTextureMessage: &pb.InvalidCompanionTextureMessage{Message: "Invalid companion texture"}}})
		return
	}

	conn, err := websocket.Accept(w, r, acceptOptions(token))
	if err != nil {
		return
	}
	if hasResume {
		// A resume that passed the checks (a renewed token misses the fast path) still takes over the session its
		// connection id names, if it is the same user's (PusherRoomSocketController open, replaceSocket).
		s, ok := srv.retained.Get(q.Get("connectionId"))
		switch {
		case !ok || s.t.ending():
			_ = conn.Close(websocket.StatusPolicyViolation, "Cannot replace socket: previous connection not retained")
		case s.info.userUUID != member.UserUUID:
			_ = conn.Close(websocket.StatusPolicyViolation, "Cannot replace socket: user UUID mismatch")
		default:
			s.resume(conn, resumeNonce)
		}
		return
	}
	s := newSession(srv, sessionInfo{
		token: token, roomID: q.Get("roomId"), connectionID: q.Get("connectionId"), tabID: q.Get("tabId"),
		userUUID: member.UserUUID, ipAddress: netguard.ClientIP(r, srv.cfg.TrustedProxies), isLogged: tok.AccessToken != "", member: member, chatID: q.Get("chatID"), roomName: q.Get("roomName"),
		lastCommandID: q.Get("lastCommandId"),
	})
	// Attached before the session can be found: a resume coming at once replaces this connection, not the reverse.
	s.t.attach(conn)
	if id := s.info.connectionID; id != "" {
		srv.retained.Compute(id, func(*Session, bool) (*Session, bool) { return s, true })
	}
	s.start(conn)
}

// reject upgrades the connection only to send why it is refused, then closes it (rejectedOpen).
func (srv *Server) reject(w http.ResponseWriter, r *http.Request, token string, nonce uint32, msg *pb.ServerToClientMessage) {
	conn, err := websocket.Accept(w, r, acceptOptions(token))
	if err != nil {
		return
	}
	b, err := proto.Marshal(msg)
	if err != nil {
		panic(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), writeTimeout)
	defer cancel()
	// The socket may already be closed: there is nobody left to tell.
	_ = conn.Write(ctx, websocket.MessageBinary, directFrame(nonce, b))
	_ = conn.Close(websocket.StatusNormalClosure, "Error message sent")
}

func internalError(details string) *pb.ServerToClientMessage {
	return errorScreen(errorScreenData{Type: "error", Code: "internal_error", Title: "500 Internal Server Error",
		Subtitle: "Something wrong happened while connecting!", Details: details})
}

var jsDecimal = regexp.MustCompile(`^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$`)

// parseNonce reads lastReceivedNonce as parseReconnectNonce does, with JavaScript's Number(): "41.0", "4.1e1" and
// "0x29" are 41, a blank is 0. Anything else than an integer of 0..MaxUint32 (a nonce's range) is refused.
func parseNonce(raw string) (uint32, bool) {
	s := strings.TrimFunc(raw, func(r rune) bool { return r == '\uFEFF' || (unicode.IsSpace(r) && r != '\u0085') })
	var f float64
	switch {
	case s == "":
		return 0, true
	case len(s) > 2 && s[0] == '0' && strings.ContainsRune("xXoObB", rune(s[1])):
		base := map[byte]int{'x': 16, 'o': 8, 'b': 2}[s[1]|0x20]
		n, err := strconv.ParseUint(s[2:], base, 32)
		return uint32(n), err == nil
	case jsDecimal.MatchString(s):
		f, _ = strconv.ParseFloat(s, 64) // out of range: ±Inf, refused below
	default:
		return 0, false
	}
	if f != math.Trunc(f) || f < 0 || f > math.MaxUint32 {
		return 0, false
	}
	return uint32(f), true
}

// validateQuery checks the query of /ws/room like the zod schema of IoSocketController.
func validateQuery(q url.Values) string {
	var problems []string
	for _, name := range []string{"roomId", "version", "chatID", "roomName", "cameraState", "microphoneState", "tabId"} {
		if !q.Has(name) {
			problems = append(problems, "Parameter "+name+": Required")
		}
	}
	if q.Has("tabId") && q.Get("tabId") == "" {
		problems = append(problems, "Parameter tabId: String must contain at least 1 character(s)")
	}
	return strings.Join(problems, "\n")
}

// RetainedSessions counts the sessions a client can resume, for tests.
func (srv *Server) RetainedSessions() int { return srv.retained.Len() }

// FlushVariables waits until the variable writes are stored, for a shutdown.
func (srv *Server) FlushVariables(ctx context.Context) error { return srv.varWriter.Flush(ctx) }
