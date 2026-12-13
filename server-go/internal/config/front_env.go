package config

import (
	"net/url"
	"time"
)

func frontEnv(v *vars, c *Config, environ map[string]string) FrontEnv {
	var publicMapStoragePrefix *string
	if c.PublicMapStorageURL != "" {
		if u, err := url.Parse(c.PublicMapStorageURL); err == nil {
			publicMapStoragePrefix = &u.Path
		}
	}
	profileProvider := firstNonEmpty(v.OpenidProfileScreenProvider, v.OPIDProfileScreenProvider)
	if adminURL := v.AdminURL; profileProvider == "" && adminURL != "" {
		profileProvider = adminURL + "/profile"
	}
	c.ProfileScreenProvider = profileProvider
	c.AutologinURL = v.AutologinURL
	if c.AutologinURL == "" && c.AdminURL != "" {
		c.AutologinURL = c.AdminURL + "/workadventure/login"
	}

	return FrontEnv{
		DesktopAppRecommendedVersion:   optional(c.DesktopAppRecommendedVersion),
		DesktopAppMinimumVersion:       optional(c.DesktopAppMinimumVersion),
		DesktopAppDownloadURL:          optional(c.DesktopAppDownloadURL),
		DebugMode:                      v.DebugMode,
		PusherURL:                      c.PusherURL,
		FrontURL:                       c.FrontURL,
		AdminURL:                       optional(v.AdminURL),
		IconURL:                        v.IconURL,
		SkipRenderOptimizations:        v.SkipRenderOptimizations,
		JitsiURL:                       optional(v.JitsiURL),
		JitsiPrivateMode:               v.JitsiPrivateMode,
		EnableMapEditor:                c.EnableMapEditor,
		PublicMapStoragePrefix:         publicMapStoragePrefix,
		MaxUsernameLength:              v.MaxUsernameLength,
		MaxPerGroup:                    c.MaxPerGroup,
		ProximityFileTransferMaxUsers:  v.ProximityFileTransferMaxUsers,
		MaxDisplayedVideos:             v.MaxDisplayedVideos,
		LivekitPixelDensity:            v.LivekitPixelDensity,
		ContactURL:                     optional(v.ContactURL),
		PosthogAPIKey:                  optional(v.PosthogAPIKey),
		PosthogURL:                     optional(v.PosthogURL),
		DisableAnonymous:               c.DisableAnonymous,
		EnableOpenID:                   v.OpenidClientID != "" || v.OPIDClientID != "",
		OPIDProfileScreenProvider:      optional(profileProvider),
		OPIDWokaNamePolicy:             c.OpidWokaNamePolicy,
		EnableChatUpload:               c.EnableChatUpload,
		FallbackLocale:                 optional(v.FallbackLocale),
		EnableReportIssuesMenu:         v.EnableReportIssuesMenu,
		ReportIssuesURL:                optional(v.ReportIssuesURL),
		ClientDisconnectionRetentionMS: int(c.ClientDisconnectRetention / time.Millisecond),
		SentryDSNFront:                 sentryDSN(v, environ),
		SentryDSNPusher:                optional(v.SentryDSNPusher),
		SentryEnvironment:              optional(v.SentryEnvironment),
		SentryRelease:                  optional(v.SentryRelease),
		SentryTracesSampleRate:         v.SentryTracesSampleRate,
		WokaSpeed:                      v.WokaSpeed,
		KlaxoonEnabled:                 v.KlaxoonEnabled,
		KlaxoonClientID:                optional(v.KlaxoonClientID),
		YoutubeEnabled:                 v.YoutubeEnabled,
		GoogleDriveEnabled:             v.GoogleDriveEnabled,
		GoogleDocsEnabled:              v.GoogleDocsEnabled,
		GoogleSheetsEnabled:            v.GoogleSheetsEnabled,
		GoogleSlidesEnabled:            v.GoogleSlidesEnabled,
		EraserEnabled:                  v.EraserEnabled,
		ExcalidrawEnabled:              v.ExcalidrawEnabled,
		ExcalidrawDomains:              list(v.ExcalidrawDomains),
		CardsEnabled:                   v.CardsEnabled,
		TldrawEnabled:                  v.TldrawEnabled,
		MinimumDistance:                c.MinimumDistance,
		GoogleDrivePickerClientID:      optional(v.GoogleDrivePickerClientID),
		GoogleDrivePickerAppID:         optional(v.GoogleDrivePickerAppID),
		EmbedlyKey:                     optional(v.EmbedlyKey),
		MatrixPublicURI:                optional(v.MatrixPublicURI),
		EnableChat:                     c.EnableChat,
		EnableChatOnlineList:           c.EnableChatOnlineList,
		EnableChatDisconnectedList:     c.EnableChatDisconnectedList,
		MatrixAdminUser:                optional(v.MatrixAdminUser),
		MatrixDomain:                   optional(v.MatrixDomain),
		EnableSay:                      c.EnableSay,
		EnableIssueReport:              c.EnableIssueReport,
		GRPCMaxMessageSize:             v.GRPCMaxMessageSize,
		TurnCredentialsRenewalTime:     v.TurnCredentialsRenewalTime,
		DefaultWokaName:                c.DefaultWokaName,
		DefaultWokaTexture:             c.DefaultWokaTexture,
		SkipCameraPage:                 c.SkipCameraPage,
		BypassApp:                      c.BypassApp,
		ProvideDefaultWokaName:         optional(c.ProvideDefaultWokaName),
		ProvideDefaultWokaTexture:      optional(c.ProvideDefaultWokaTexture),
		EnableTutorial:                 c.EnableTutorial,
		OnboardingStartDelay:           c.OnboardingStartDelay,
	}
}

// optional is s, or nil (left out of the JSON) when empty.
func optional(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// FrontEnv is window.env in the HTML page: the FRONT_ENVIRONMENT_VARIABLES object of
// play/src/pusher/enums/EnvironmentVariable.ts. An optional value left unset is left out, like JSON.stringify drops
// undefined.
type FrontEnv struct {
	DesktopAppRecommendedVersion   *string  `json:"DESKTOP_APP_RECOMMENDED_VERSION,omitempty"`
	DesktopAppMinimumVersion       *string  `json:"DESKTOP_APP_MINIMUM_VERSION,omitempty"`
	DesktopAppDownloadURL          *string  `json:"DESKTOP_APP_DOWNLOAD_URL,omitempty"`
	DebugMode                      bool     `json:"DEBUG_MODE"`
	PusherURL                      string   `json:"PUSHER_URL"`
	FrontURL                       string   `json:"FRONT_URL"`
	AdminURL                       *string  `json:"ADMIN_URL,omitempty"`
	IconURL                        string   `json:"ICON_URL"`
	SkipRenderOptimizations        bool     `json:"SKIP_RENDER_OPTIMIZATIONS"`
	JitsiURL                       *string  `json:"JITSI_URL,omitempty"`
	JitsiPrivateMode               bool     `json:"JITSI_PRIVATE_MODE"`
	EnableMapEditor                bool     `json:"ENABLE_MAP_EDITOR"`
	PublicMapStoragePrefix         *string  `json:"PUBLIC_MAP_STORAGE_PREFIX,omitempty"`
	MaxUsernameLength              int      `json:"MAX_USERNAME_LENGTH"`
	MaxPerGroup                    int      `json:"MAX_PER_GROUP"`
	ProximityFileTransferMaxUsers  int      `json:"PROXIMITY_FILE_TRANSFER_MAX_USERS"`
	MaxDisplayedVideos             int      `json:"MAX_DISPLAYED_VIDEOS"`
	LivekitPixelDensity            float64  `json:"LIVEKIT_PIXEL_DENSITY"`
	ContactURL                     *string  `json:"CONTACT_URL,omitempty"`
	PosthogAPIKey                  *string  `json:"POSTHOG_API_KEY,omitempty"`
	PosthogURL                     *string  `json:"POSTHOG_URL,omitempty"`
	DisableAnonymous               bool     `json:"DISABLE_ANONYMOUS"`
	EnableOpenID                   bool     `json:"ENABLE_OPENID"`
	OPIDProfileScreenProvider      *string  `json:"OPID_PROFILE_SCREEN_PROVIDER,omitempty"`
	OPIDWokaNamePolicy             string   `json:"OPID_WOKA_NAME_POLICY"`
	EnableChatUpload               bool     `json:"ENABLE_CHAT_UPLOAD"`
	FallbackLocale                 *string  `json:"FALLBACK_LOCALE,omitempty"`
	EnableReportIssuesMenu         bool     `json:"ENABLE_REPORT_ISSUES_MENU"`
	ReportIssuesURL                *string  `json:"REPORT_ISSUES_URL,omitempty"`
	ClientDisconnectionRetentionMS int      `json:"CLIENT_DISCONNECTION_RETENTION_MS"`
	SentryDSNFront                 *string  `json:"SENTRY_DSN_FRONT,omitempty"`
	SentryDSNPusher                *string  `json:"SENTRY_DSN_PUSHER,omitempty"`
	SentryEnvironment              *string  `json:"SENTRY_ENVIRONMENT,omitempty"`
	SentryRelease                  *string  `json:"SENTRY_RELEASE,omitempty"`
	SentryTracesSampleRate         float64  `json:"SENTRY_TRACES_SAMPLE_RATE"`
	WokaSpeed                      int      `json:"WOKA_SPEED"`
	KlaxoonEnabled                 bool     `json:"KLAXOON_ENABLED"`
	KlaxoonClientID                *string  `json:"KLAXOON_CLIENT_ID,omitempty"`
	YoutubeEnabled                 bool     `json:"YOUTUBE_ENABLED"`
	GoogleDriveEnabled             bool     `json:"GOOGLE_DRIVE_ENABLED"`
	GoogleDocsEnabled              bool     `json:"GOOGLE_DOCS_ENABLED"`
	GoogleSheetsEnabled            bool     `json:"GOOGLE_SHEETS_ENABLED"`
	GoogleSlidesEnabled            bool     `json:"GOOGLE_SLIDES_ENABLED"`
	EraserEnabled                  bool     `json:"ERASER_ENABLED"`
	ExcalidrawEnabled              bool     `json:"EXCALIDRAW_ENABLED"`
	ExcalidrawDomains              []string `json:"EXCALIDRAW_DOMAINS"`
	CardsEnabled                   bool     `json:"CARDS_ENABLED"`
	TldrawEnabled                  bool     `json:"TLDRAW_ENABLED"`
	MinimumDistance                int      `json:"MINIMUM_DISTANCE"`
	GoogleDrivePickerClientID      *string  `json:"GOOGLE_DRIVE_PICKER_CLIENT_ID,omitempty"`
	GoogleDrivePickerAppID         *string  `json:"GOOGLE_DRIVE_PICKER_APP_ID,omitempty"`
	EmbedlyKey                     *string  `json:"EMBEDLY_KEY,omitempty"`
	MatrixPublicURI                *string  `json:"MATRIX_PUBLIC_URI,omitempty"`
	EnableChat                     bool     `json:"ENABLE_CHAT"`
	EnableChatOnlineList           bool     `json:"ENABLE_CHAT_ONLINE_LIST"`
	EnableChatDisconnectedList     bool     `json:"ENABLE_CHAT_DISCONNECTED_LIST"`
	MatrixAdminUser                *string  `json:"MATRIX_ADMIN_USER,omitempty"`
	MatrixDomain                   *string  `json:"MATRIX_DOMAIN,omitempty"`
	EnableSay                      bool     `json:"ENABLE_SAY"`
	EnableIssueReport              bool     `json:"ENABLE_ISSUE_REPORT"`
	GRPCMaxMessageSize             int      `json:"GRPC_MAX_MESSAGE_SIZE"`
	TurnCredentialsRenewalTime     int      `json:"TURN_CREDENTIALS_RENEWAL_TIME"`
	DefaultWokaName                string   `json:"DEFAULT_WOKA_NAME"`
	DefaultWokaTexture             string   `json:"DEFAULT_WOKA_TEXTURE"`
	SkipCameraPage                 bool     `json:"SKIP_CAMERA_PAGE"`
	BypassApp                      bool     `json:"BYPASS_APP"`
	ProvideDefaultWokaName         *string  `json:"PROVIDE_DEFAULT_WOKA_NAME,omitempty"`
	ProvideDefaultWokaTexture      *string  `json:"PROVIDE_DEFAULT_WOKA_TEXTURE,omitempty"`
	EnableTutorial                 bool     `json:"ENABLE_TUTORIAL"`
	OnboardingStartDelay           int      `json:"ONBOARDING_START_DELAY"`
}

// sentryDSN is SENTRY_DSN_FRONT as the pusher gives it: set but empty is "", which the front tells apart from unset
// (the issue report button).
func sentryDSN(v *vars, environ map[string]string) *string {
	if dsn, set := environ["SENTRY_DSN_FRONT"]; set {
		return &dsn
	}
	return optional(v.SentryDSNFront)
}
