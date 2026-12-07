use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::Arc;
use std::time::Duration;

use parking_lot::Mutex;
use serde_json::{Map, Value, json};
use tokio::sync::watch;
use uuid::Uuid;

use crate::AppState;
use crate::error::ErrorReport;

const MAX_PENDING_REPORTS: usize = 100;
const FLUSH_AT: usize = 20;

struct QueueState {
    pending: VecDeque<ErrorReport>,
    seen: HashSet<Uuid>,
    seen_order: VecDeque<Uuid>,
    dropped: u64,
    backlog_flusher: Option<tokio::task::JoinHandle<()>>,
}

#[derive(Clone, Copy, Debug)]
pub struct IntentionalNotReady;

pub struct Observability {
    posthog: Option<PostHogConfig>,
    sentry: Option<SentryConfig>,
    pub otlp: Option<OtlpTarget>,
    http: reqwest::Client,
    environment: String,
    release: String,
    pub enabled: bool,
    pub sample_rate: f64,
    queue: Mutex<QueueState>,
    flush_lock: tokio::sync::Mutex<()>,
}

impl Observability {
    pub fn new(raw: &HashMap<String, String>, http: reqwest::Client) -> Self {
        let posthog = PostHogConfig::from_raw(raw);
        if (raw.contains_key("POSTHOG_API_KEY") || raw.contains_key("POSTHOG_URL")) && posthog.is_none() {
            tracing::warn!("PostHog exception capture disabled because its configuration is invalid");
        }
        let sentry = SentryConfig::from_raw(raw);
        if raw.contains_key("SENTRY_DSN_PUSHER") && sentry.is_none() {
            tracing::warn!("Sentry error capture disabled because its configuration is invalid");
        }
        let otlp = OtlpTarget::from_raw(raw, posthog.as_ref());
        if raw.contains_key("OTEL_EXPORTER_OTLP_ENDPOINT") && otlp.is_none() {
            tracing::warn!("OTLP export target disabled because its configuration is invalid");
        }
        let environment = nonempty(raw, "OBSERVABILITY_ENVIRONMENT")
            .or_else(|| nonempty(raw, "NODE_ENV"))
            .unwrap_or_else(|| "development".into());
        let release = nonempty(raw, "OBSERVABILITY_RELEASE").unwrap_or_else(|| "unknown".into());
        let configured_sample_rate = nonempty(raw, "OBSERVABILITY_SAMPLE_RATE");
        let parsed_sample_rate = configured_sample_rate.as_deref().map(crate::config::js_number).unwrap_or(0.1);
        let valid_sample_rate = parsed_sample_rate.is_finite() && (0.0..=1.0).contains(&parsed_sample_rate);
        if configured_sample_rate.is_some() && !valid_sample_rate {
            tracing::warn!("observability telemetry disabled because its sample rate is invalid");
        }
        let sample_rate = if valid_sample_rate { parsed_sample_rate } else { 0.1 };
        let enabled = raw.get("OBSERVABILITY_ENABLED").is_some_and(|value| value == "true") && valid_sample_rate;
        Self {
            posthog,
            sentry,
            otlp,
            http,
            environment,
            release,
            enabled,
            sample_rate,
            queue: Mutex::new(QueueState {
                pending: VecDeque::new(),
                seen: HashSet::new(),
                seen_order: VecDeque::new(),
                dropped: 0,
                backlog_flusher: None,
            }),
            flush_lock: tokio::sync::Mutex::new(()),
        }
    }

    pub fn capture(self: &Arc<Self>, report: ErrorReport) {
        if self.posthog.is_none() && self.sentry.is_none() && !(self.enabled && self.otlp.is_some()) {
            return;
        }
        let runtime = tokio::runtime::Handle::try_current().ok();
        let mut queue = self.queue.lock();
        if !queue.seen.insert(report.id()) {
            return;
        }
        queue.seen_order.push_back(report.id());
        if queue.seen_order.len() > 4096
            && let Some(expired) = queue.seen_order.pop_front()
        {
            queue.seen.remove(&expired);
        }
        if queue.pending.len() == MAX_PENDING_REPORTS {
            queue.pending.pop_front();
            queue.dropped = queue.dropped.saturating_add(1);
        }
        queue.pending.push_back(report);
        if queue.pending.len() >= FLUSH_AT
            && queue.backlog_flusher.is_none()
            && let Some(runtime) = runtime
        {
            let observability = Arc::clone(self);
            queue.backlog_flusher = Some(runtime.spawn(async move { observability.flush_backlog().await }));
        }
        drop(queue);
    }

    async fn flush_backlog(self: Arc<Self>) {
        loop {
            self.flush().await;
            let mut queue = self.queue.lock();
            if queue.pending.len() >= FLUSH_AT {
                continue;
            }
            queue.backlog_flusher = None;
            break;
        }
    }

    pub async fn cancel_backlog_flush(&self) {
        let backlog_flusher = { self.queue.lock().backlog_flusher.take() };
        if let Some(backlog_flusher) = backlog_flusher {
            backlog_flusher.abort();
            if let Err(error) = backlog_flusher.await
                && !error.is_cancelled()
            {
                tracing::warn!(%error, "telemetry backlog flusher failed while stopping");
            }
        }
    }

    pub fn spawn(self: Arc<Self>, mut shutdown: watch::Receiver<bool>) -> tokio::task::JoinHandle<()> {
        tokio::spawn(async move {
            let interval = Duration::from_secs(10);
            let mut ticker = tokio::time::interval_at(tokio::time::Instant::now() + interval, interval);
            loop {
                tokio::select! {
                    _ = ticker.tick() => self.flush().await,
                    changed = shutdown.changed() => {
                        if changed.is_err() || *shutdown.borrow() {
                            self.flush().await;
                            break;
                        }
                    }
                }
            }
        })
    }

    pub async fn flush(&self) {
        let _single_flight = self.flush_lock.lock().await;
        let (reports, dropped) = {
            let mut queue = self.queue.lock();
            let reports = std::mem::take(&mut queue.pending);
            (reports, std::mem::take(&mut queue.dropped))
        };
        if dropped > 0 {
            tracing::warn!(dropped, "telemetry reports were dropped after reaching the queue limit");
        }
        if reports.is_empty() {
            return;
        }
        if let Some(config) = &self.posthog {
            let events = reports.iter().map(|report| self.posthog_event(report)).collect::<Vec<_>>();
            let body = posthog_batch(config, events, &iso_timestamp());
            let mut request = self.http.post(config.capture_url()).timeout(Duration::from_secs(3)).json(&body);
            if config.capture_mode == CaptureMode::V1 {
                request = request.bearer_auth(config.api_key());
            }
            let result = request.send().await;
            match result {
                Ok(response) if response.status().is_success() => {}
                Ok(response) => tracing::warn!(status = response.status().as_u16(), "PostHog exception capture failed"),
                Err(error) => tracing::warn!(%error, "PostHog exception capture failed"),
            }
        }
        if let Some(sentry) = &self.sentry {
            for report in &reports {
                self.send_sentry(sentry, report).await;
            }
        }
        if self.enabled
            && let Some(target) = &self.otlp
        {
            self.send_otlp(target, &reports).await;
        }
    }

    fn posthog_event(&self, report: &ErrorReport) -> Value {
        let event = json!({
            "distinct_id": Uuid::new_v4().to_string(),
            "event": "$exception",
            "timestamp": iso_timestamp(),
            "uuid": Uuid::now_v7().to_string(),
            "properties": {
                "$exception_level": "error",
                "$process_person_profile": false,
                "service": "pusher",
                "environment": self.environment,
                "release": self.release,
                "entryPoint": report.entry_point,
                "$exception_list": [{
                    "type": report.kind,
                    "value": report.message,
                    "mechanism": {"type": "generic", "handled": true}
                }]
            }
        });
        let mut event = sanitize_posthog_exception(&event);
        if let Some(properties) = event.get_mut("properties").and_then(Value::as_object_mut) {
            properties.insert("$lib".into(), Value::String("posthog-node".into()));
            properties.insert("$lib_version".into(), Value::String("5.70.0".into()));
            properties.insert("$geoip_disable".into(), Value::Bool(true));
        }
        event
    }

    async fn send_sentry(&self, sentry: &SentryConfig, report: &ErrorReport) {
        let event_id = Uuid::new_v4().simple().to_string();
        let timestamp = iso_timestamp();
        let event = json!({
            "event_id": event_id,
            "timestamp": timestamp,
            "platform": "rust",
            "level": "error",
            "logger": "workadventure",
            "message": {"formatted": report.message},
            "exception": {"values": [{"type": report.kind, "value": report.message, "mechanism": {"type": "generic", "handled": true}}]},
            "tags": {"service": "pusher", "entryPoint": report.entry_point}
        });
        let event = match serde_json::to_vec(&event) {
            Ok(event) => event,
            Err(error) => {
                tracing::warn!(%error, "Sentry event serialization failed");
                return;
            }
        };
        let envelope = format!(
            "{event_id}\n{{\"sent_at\":\"{timestamp}\"}}\n{{\"type\":\"event\",\"content_type\":\"application/json\",\"length\":{}}}\n{}",
            event.len(),
            String::from_utf8_lossy(&event),
        );
        let result = self
            .http
            .post(sentry.envelope_url.clone())
            .timeout(Duration::from_secs(3))
            .header("Content-Type", "application/x-sentry-envelope")
            .body(envelope)
            .send()
            .await;
        match result {
            Ok(response) if response.status().is_success() => {}
            Ok(response) => tracing::warn!(status = response.status().as_u16(), "Sentry error capture failed"),
            Err(error) => tracing::warn!(%error, "Sentry error capture failed"),
        }
    }

    async fn send_otlp(&self, target: &OtlpTarget, reports: &VecDeque<ErrorReport>) {
        let body = otlp_logs(reports, &self.environment, &self.release);
        let mut request = self.http.post(target.endpoint(OtlpSignal::Logs)).timeout(Duration::from_secs(3)).json(&body);
        if let Some(api_key) = target.api_key() {
            request = request.bearer_auth(api_key);
        }
        match request.send().await {
            Ok(response) if response.status().is_success() => {}
            Ok(response) => tracing::warn!(status = response.status().as_u16(), "OTLP log export failed"),
            Err(error) => tracing::warn!(%error, "OTLP log export failed"),
        }
    }
}

pub async fn capture_errors(
    axum::extract::State(state): axum::extract::State<AppState>,
    request: axum::extract::Request,
    next: axum::middleware::Next,
) -> axum::response::Response {
    let mut response = next.run(request).await;
    let intentional_not_ready = response.extensions_mut().remove::<IntentionalNotReady>().is_some();
    if !intentional_not_ready {
        let report = response.extensions_mut().remove::<ErrorReport>().or_else(|| {
            response.status().is_server_error().then(|| {
                ErrorReport::new("HttpError", format!("HTTP {} response", response.status().as_u16()), "pusher.error")
            })
        });
        if let Some(report) = report {
            state.observability.capture(report);
        }
    }
    response
}

pub fn install_panic_hook(observability: Arc<Observability>) {
    static INSTALLED: std::sync::OnceLock<()> = std::sync::OnceLock::new();
    INSTALLED.get_or_init(|| {
        let previous = std::panic::take_hook();
        let observability = Arc::downgrade(&observability);
        std::panic::set_hook(Box::new(move |info| {
            if let Some(observability) = observability.upgrade() {
                observability.capture(ErrorReport::panic(info));
            }
            previous(info);
        }));
    });
}

fn nonempty(raw: &HashMap<String, String>, name: &str) -> Option<String> {
    raw.get(name).filter(|value| !value.is_empty()).cloned()
}

fn iso_timestamp() -> String {
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default();
    let seconds = now.as_secs() as i64;
    let days = seconds.div_euclid(86_400);
    let day_seconds = seconds.rem_euclid(86_400);
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 }.div_euclid(146_097);
    let day_of_era = z - era * 146_097;
    let year_of_era = (day_of_era - day_of_era / 1_460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let mut year = year_of_era + era * 400;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let month_prime = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * month_prime + 2) / 5 + 1;
    let month = month_prime + if month_prime < 10 { 3 } else { -9 };
    year += i64::from(month <= 2);
    let hour = day_seconds / 3_600;
    let minute = day_seconds % 3_600 / 60;
    let second = day_seconds % 60;
    let millis = now.subsec_millis();
    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}.{millis:03}Z")
}

#[derive(Clone, Debug)]
struct SentryConfig {
    envelope_url: reqwest::Url,
}

impl SentryConfig {
    fn from_raw(raw: &HashMap<String, String>) -> Option<Self> {
        let mut dsn = reqwest::Url::parse(raw.get("SENTRY_DSN_PUSHER")?.trim()).ok()?;
        if !matches!(dsn.scheme(), "http" | "https")
            || dsn.host_str().is_none()
            || dsn.password().is_some()
            || dsn.query().is_some()
            || dsn.fragment().is_some()
        {
            return None;
        }
        let public_key = dsn.username().to_owned();
        if public_key.is_empty() {
            return None;
        }
        let mut segments =
            dsn.path_segments()?.filter(|segment| !segment.is_empty()).map(str::to_owned).collect::<Vec<_>>();
        let project_id = segments.pop()?;
        let prefix = if segments.is_empty() { String::new() } else { format!("/{}/", segments.join("/")) };
        dsn.set_username("").ok()?;
        dsn.set_path(&format!("{prefix}api/{project_id}/envelope/"));
        dsn.set_query(None);
        dsn.query_pairs_mut()
            .append_pair("sentry_key", &public_key)
            .append_pair("sentry_version", "7")
            .append_pair("sentry_client", "workadventure-rust/0.1.0");
        Some(Self { envelope_url: dsn })
    }
}

#[derive(Clone, Debug)]
pub struct PostHogConfig {
    api_key: String,
    base_url: reqwest::Url,
    capture_mode: CaptureMode,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum CaptureMode {
    V0,
    V1,
}

impl PostHogConfig {
    pub fn from_raw(raw: &HashMap<String, String>) -> Option<Self> {
        let api_key = raw.get("POSTHOG_API_KEY")?.trim();
        if api_key.is_empty() || api_key.starts_with("phx_") {
            return None;
        }
        let mut base_url = parse_http_url(raw.get("POSTHOG_URL")?.trim())?;
        trim_one_trailing_slash(&mut base_url);
        let capture_mode = if raw.get("POSTHOG_CAPTURE_MODE").is_some_and(|mode| mode == "v1") {
            CaptureMode::V1
        } else {
            CaptureMode::V0
        };
        Some(Self { api_key: api_key.to_owned(), base_url, capture_mode })
    }

    pub fn api_key(&self) -> &str {
        &self.api_key
    }

    pub fn capture_url(&self) -> reqwest::Url {
        match self.capture_mode {
            CaptureMode::V0 => append_path(&self.base_url, "/batch/"),
            CaptureMode::V1 => append_path(&self.base_url, "/i/v1/analytics/events"),
        }
    }
}

fn posthog_batch(config: &PostHogConfig, batch: Vec<Value>, timestamp: &str) -> Value {
    match config.capture_mode {
        CaptureMode::V0 => json!({ "api_key": config.api_key, "batch": batch, "sent_at": timestamp }),
        CaptureMode::V1 => json!({ "batch": batch, "created_at": timestamp }),
    }
}

fn otlp_logs(reports: &VecDeque<ErrorReport>, environment: &str, release: &str) -> Value {
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default();
    let time_unix_nano = now.as_nanos().min(u64::MAX as u128).to_string();
    let attribute =
        |key: &str, value: &str| json!({ "key": key, "value": { "stringValue": redact_diagnostic(value) } });
    json!({
        "resourceLogs": [{
            "resource": {"attributes": [
                attribute("service.name", "pusher"),
                attribute("deployment.environment", environment),
                attribute("service.version", release),
            ]},
            "scopeLogs": [{
                "scope": {"name": "workadventure-rust"},
                "logRecords": reports.iter().map(|report| json!({
                    "timeUnixNano": time_unix_nano,
                    "severityNumber": 17,
                    "severityText": "ERROR",
                    "body": {"stringValue": redact_diagnostic(&report.message)},
                    "attributes": [
                        attribute("exception.type", &report.kind),
                        attribute("entryPoint", &report.entry_point),
                    ],
                })).collect::<Vec<_>>(),
            }],
        }],
    })
}

#[derive(Clone, Copy, Debug)]
pub enum OtlpSignal {
    Traces,
    Logs,
    Metrics,
}

impl OtlpSignal {
    fn path(self) -> &'static str {
        match self {
            Self::Traces => "traces",
            Self::Logs => "logs",
            Self::Metrics => "metrics",
        }
    }
}

#[derive(Clone)]
pub enum OtlpTarget {
    Custom(reqwest::Url),
    PostHog { base_url: reqwest::Url, api_key: String },
}

impl OtlpTarget {
    pub fn from_raw(raw: &HashMap<String, String>, posthog: Option<&PostHogConfig>) -> Option<Self> {
        if let Some(configured) = raw.get("OTEL_EXPORTER_OTLP_ENDPOINT") {
            let mut endpoint = parse_http_url(configured.trim())?;
            trim_one_trailing_slash(&mut endpoint);
            return Some(Self::Custom(endpoint));
        }
        let posthog = posthog?;
        Some(Self::PostHog { base_url: append_path(&posthog.base_url, "/i"), api_key: posthog.api_key.clone() })
    }

    pub fn endpoint(&self, signal: OtlpSignal) -> reqwest::Url {
        let base = match self {
            Self::Custom(url) => url,
            Self::PostHog { base_url, .. } => base_url,
        };
        append_path(base, &format!("/v1/{}", signal.path()))
    }

    fn api_key(&self) -> Option<&str> {
        match self {
            Self::Custom(_) => None,
            Self::PostHog { api_key, .. } => Some(api_key),
        }
    }
}

fn parse_http_url(raw: &str) -> Option<reqwest::Url> {
    let url = reqwest::Url::parse(raw).ok()?;
    if !matches!(url.scheme(), "http" | "https")
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return None;
    }
    Some(url)
}

fn trim_one_trailing_slash(url: &mut reqwest::Url) {
    if url.path().ends_with('/') && url.path() != "/" {
        let mut path = url.path().to_owned();
        path.pop();
        url.set_path(&path);
    }
}

fn append_path(base: &reqwest::Url, suffix: &str) -> reqwest::Url {
    let mut url = base.clone();
    let path = url.path().trim_end_matches('/');
    url.set_path(&format!("{path}{suffix}"));
    url
}

/// Applies the PostHog exception allowlist before an exception event leaves this process.
pub fn sanitize_posthog_exception(event: &Value) -> Value {
    if event.get("event").and_then(Value::as_str) != Some("$exception") {
        return event.clone();
    }

    let mut output = Map::new();
    output.insert("event".into(), Value::String("$exception".into()));
    for key in ["distinct_id", "timestamp", "uuid"] {
        if let Some(value) = event.get(key).and_then(Value::as_str) {
            output.insert(key.into(), Value::String(value.into()));
        }
    }
    if let Some(properties) = event.get("properties").and_then(Value::as_object) {
        output.insert("properties".into(), sanitize_exception_properties(properties));
    }
    Value::Object(output)
}

fn sanitize_exception_properties(properties: &Map<String, Value>) -> Value {
    let mut output = Map::new();
    for key in ["$exception_level", "service", "environment", "release", "trace_id", "entryPoint"] {
        if let Some(value) = properties.get(key).and_then(Value::as_str) {
            output.insert(key.into(), Value::String(redact_diagnostic(value)));
        }
    }
    if let Some(value) = properties.get("$process_person_profile").and_then(Value::as_bool) {
        output.insert("$process_person_profile".into(), Value::Bool(value));
    }
    if let Some(exceptions) = properties.get("$exception_list").and_then(Value::as_array) {
        let exceptions = exceptions.iter().filter_map(sanitize_exception).collect();
        output.insert("$exception_list".into(), Value::Array(exceptions));
    }
    Value::Object(output)
}

fn sanitize_exception(exception: &Value) -> Option<Value> {
    let exception = exception.as_object()?;
    let mut output = Map::new();
    for key in ["type", "value"] {
        if let Some(value) = exception.get(key).and_then(Value::as_str) {
            output.insert(key.into(), Value::String(redact_diagnostic(value)));
        }
    }
    if let Some(mechanism) = exception.get("mechanism").and_then(Value::as_object) {
        let mut safe = Map::new();
        for key in ["type", "source"] {
            if let Some(value) = mechanism.get(key).and_then(Value::as_str) {
                safe.insert(key.into(), Value::String(redact_diagnostic(value)));
            }
        }
        for key in ["handled", "synthetic", "is_exception_group"] {
            if let Some(value) = mechanism.get(key).and_then(Value::as_bool) {
                safe.insert(key.into(), Value::Bool(value));
            }
        }
        for key in ["exception_id", "parent_id"] {
            if let Some(value) = mechanism.get(key).filter(|value| value.is_number()) {
                safe.insert(key.into(), value.clone());
            }
        }
        if !safe.is_empty() {
            output.insert("mechanism".into(), Value::Object(safe));
        }
    }
    if let Some(stacktrace) = exception.get("stacktrace").and_then(Value::as_object) {
        let mut safe = Map::new();
        if let Some(value) = stacktrace.get("type").and_then(Value::as_str) {
            safe.insert("type".into(), Value::String(redact_diagnostic(value)));
        }
        if let Some(frames) = stacktrace.get("frames").and_then(Value::as_array) {
            safe.insert("frames".into(), Value::Array(frames.iter().filter_map(sanitize_frame).collect()));
        }
        output.insert("stacktrace".into(), Value::Object(safe));
    }
    Some(Value::Object(output))
}

fn sanitize_frame(frame: &Value) -> Option<Value> {
    let frame = frame.as_object()?;
    let mut output = Map::new();
    for key in ["filename", "function", "module", "platform", "chunk_id"] {
        if let Some(value) = frame.get(key).and_then(Value::as_str) {
            output.insert(key.into(), Value::String(redact_diagnostic(value)));
        }
    }
    for key in ["lineno", "colno"] {
        if let Some(value) = frame.get(key).filter(|value| value.is_number()) {
            output.insert(key.into(), value.clone());
        }
    }
    if let Some(value) = frame.get("in_app").and_then(Value::as_bool) {
        output.insert("in_app".into(), Value::Bool(value));
    }
    Some(Value::Object(output))
}

fn redact_diagnostic(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    for chunk in input.split_inclusive('\n') {
        let (line, ending) = if let Some(line) = chunk.strip_suffix("\r\n") {
            (line, "\r\n")
        } else if let Some(line) = chunk.strip_suffix('\n') {
            (line, "\n")
        } else {
            (chunk, "")
        };
        output.push_str(&redact_line(line));
        output.push_str(ending);
    }
    output
}

fn redact_line(line: &str) -> String {
    let words: Vec<_> = line.split_whitespace().collect();
    let mut output = Vec::with_capacity(words.len());
    let mut index = 0;
    while index < words.len() {
        let word = words[index];
        if let Some(prefix) = diagnostic_header_prefix(word) {
            output.push(format!("{prefix} [REDACTED]"));
            break;
        }
        if let Some((replacement, consumed, open_quote, skip_value)) =
            redact_sensitive_assignment(word, words.get(index + 1).copied())
        {
            output.push(replacement);
            index += consumed;
            if let Some(quote) = open_quote {
                while index < words.len() {
                    let closes_quote = words[index].contains(quote);
                    index += 1;
                    if closes_quote {
                        break;
                    }
                }
            } else if skip_value {
                index = skip_credential_value(&words, index);
            }
            continue;
        }
        if let Some(scheme) = auth_scheme(word) {
            output.push(format!("{scheme} [REDACTED]"));
            index = skip_credential_value(&words, index + 1);
            continue;
        }
        output.push(redact_inline(word));
        index += 1;
    }
    output.join(" ")
}

fn diagnostic_header_prefix(word: &str) -> Option<&str> {
    let start = word.find(|character: char| character.is_ascii_alphanumeric())?;
    let rest = &word[start..];
    let colon = rest.find(':')?;
    let key = rest[..colon].trim_matches(|character| character == '"' || character == '\'');
    if key.eq_ignore_ascii_case("authorization") || key.eq_ignore_ascii_case("cookie") {
        Some(&word[..start + colon + 1])
    } else {
        None
    }
}

fn redact_sensitive_assignment(word: &str, next: Option<&str>) -> Option<(String, usize, Option<char>, bool)> {
    let separator = word.char_indices().find(|(_, character)| matches!(character, '=' | ':'));
    let Some((delimiter_index, delimiter)) = separator else {
        let key = normalized_sensitive_key(word);
        if !is_sensitive_key(&key) {
            return None;
        }
        let value_token = next?;
        let delimiter = value_token.chars().next().filter(|character| matches!(*character, '=' | ':'))?;
        let value = &value_token[delimiter.len_utf8()..];
        let open_quote = value
            .chars()
            .next()
            .filter(|quote| matches!(*quote, '"' | '\''))
            .filter(|quote| !value[quote.len_utf8()..].contains(*quote));
        let scheme_value = value.trim_matches(|character: char| !character.is_ascii_alphanumeric());
        let (consumed, skip_value) = if value.is_empty() {
            (2, true)
        } else if auth_scheme(scheme_value).is_some() {
            (1, true)
        } else {
            (2, false)
        };
        let replacement = format!("{}{delimiter}[REDACTED]", word);
        return Some((replacement, consumed, open_quote, skip_value));
    };
    let key = normalized_sensitive_key(&word[..delimiter_index]);
    if !is_sensitive_key(&key) {
        return None;
    }
    let value = &word[delimiter_index + 1..];
    let open_quote = value
        .chars()
        .next()
        .filter(|quote| matches!(*quote, '"' | '\''))
        .filter(|quote| !value[quote.len_utf8()..].contains(*quote));
    let scheme_value = value.trim_matches(|character: char| !character.is_ascii_alphanumeric());
    let skip_value = value.is_empty() || auth_scheme(scheme_value).is_some();
    Some((format!("{}{delimiter}[REDACTED]", &word[..delimiter_index]), 1, open_quote, skip_value))
}

fn normalized_sensitive_key(key: &str) -> String {
    key.trim_matches(|character: char| !character.is_ascii_alphanumeric())
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .map(|character| character.to_ascii_lowercase())
        .collect()
}

fn skip_credential_value(words: &[&str], mut index: usize) -> usize {
    if words.get(index).is_some_and(|word| auth_scheme(word).is_some()) {
        index += 1;
    }
    let Some(word) = words.get(index) else { return index };
    let quote = word.chars().next().filter(|quote| matches!(quote, '"' | '\''));
    if let Some(quote) = quote.filter(|quote| !word[quote.len_utf8()..].contains(*quote)) {
        while let Some(word) = words.get(index) {
            let closes_quote = word.contains(quote);
            index += 1;
            if closes_quote {
                break;
            }
        }
    } else {
        index += 1;
    }
    index
}

fn auth_scheme(word: &str) -> Option<&'static str> {
    let token = word.trim_matches(|character: char| !character.is_ascii_alphanumeric());
    if token.eq_ignore_ascii_case("bearer") {
        Some("Bearer")
    } else if token.eq_ignore_ascii_case("basic") {
        Some("Basic")
    } else {
        None
    }
}

fn redact_inline(word: &str) -> String {
    let without_urls = redact_urls(word);
    redact_emails(&redact_jwts(&without_urls))
}

fn redact_urls(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut cursor = 0;
    while let Some((start, _)) = next_url(input, cursor) {
        let end = input[start..]
            .char_indices()
            .find(|(offset, character)| {
                *offset > 0
                    && (character.is_whitespace()
                        || matches!(character, '"' | '\'' | ')' | ']' | '}' | '<' | '>' | ',' | ';'))
            })
            .map_or(input.len(), |(offset, _)| start + offset);
        output.push_str(&input[cursor..start]);
        output.push_str(&strip_url_secrets(&input[start..end]));
        cursor = end;
    }
    output.push_str(&input[cursor..]);
    output
}

fn next_url(input: &str, mut cursor: usize) -> Option<(usize, usize)> {
    let schemes = ["https://", "http://", "wss://", "ws://"];
    loop {
        let (start, scheme_length) = schemes
            .iter()
            .filter_map(|scheme| {
                input
                    .as_bytes()
                    .get(cursor..)?
                    .windows(scheme.len())
                    .position(|candidate| candidate.eq_ignore_ascii_case(scheme.as_bytes()))
                    .map(|offset| (cursor + offset, scheme.len()))
            })
            .min_by_key(|(start, _)| *start)?;
        let boundary = input[..start]
            .chars()
            .next_back()
            .is_none_or(|character| !character.is_ascii_alphanumeric() && !matches!(character, '+' | '-' | '.'));
        if boundary {
            return Some((start, scheme_length));
        }
        cursor = start + 1;
    }
}

fn strip_url_secrets(url: &str) -> String {
    let Some(scheme_end) = url.find("://") else { return url.to_owned() };
    let authority_start = scheme_end + 3;
    let authority_end =
        url[authority_start..].find(['/', '?', '#']).map_or(url.len(), |offset| authority_start + offset);
    let authority = &url[authority_start..authority_end];
    let safe_authority = authority.rsplit_once('@').map_or(authority, |(_, host)| host);
    let path_end = url[authority_end..].find(['?', '#']).map_or(url.len(), |offset| authority_end + offset);
    format!("{}://{}{}", &url[..scheme_end], safe_authority, &url[authority_end..path_end])
}

fn redact_jwts(input: &str) -> String {
    let mut output = String::new();
    let mut cursor = 0;
    let mut index = 0;
    while index < input.len() {
        let character = input[index..].chars().next().expect("valid character boundary");
        if !is_jwt_character(character) {
            index += character.len_utf8();
            continue;
        }
        let start = index;
        while index < input.len() {
            let character = input[index..].chars().next().expect("valid character boundary");
            if !is_jwt_character(character) {
                break;
            }
            index += character.len_utf8();
        }
        let token = &input[start..index];
        let candidate = token.trim_end_matches('.');
        if is_jwt(candidate) {
            let candidate_end = start + candidate.len();
            output.push_str(&input[cursor..start]);
            output.push_str("[REDACTED]");
            output.push_str(&input[candidate_end..index]);
            cursor = index;
        }
    }
    output.push_str(&input[cursor..]);
    output
}

fn is_jwt_character(character: char) -> bool {
    character.is_ascii_alphanumeric() || matches!(character, '-' | '_' | '.')
}

fn is_jwt(token: &str) -> bool {
    use base64::Engine as _;

    let mut parts = token.split('.');
    let (Some(header), Some(payload), Some(signature)) = (parts.next(), parts.next(), parts.next()) else {
        return false;
    };
    if parts.next().is_some() || header.is_empty() || payload.is_empty() || signature.is_empty() {
        return false;
    }
    let Ok(decoded) = base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(header) else { return false };
    serde_json::from_slice::<Value>(&decoded)
        .ok()
        .and_then(|header| header.get("alg").and_then(Value::as_str).map(str::to_owned))
        .is_some()
}

fn redact_emails(input: &str) -> String {
    let mut output = String::new();
    let mut cursor = 0;
    let mut search = 0;
    while search < input.len() {
        let Some(offset) = input[search..].find('@') else { break };
        let at = search + offset;
        let local_start =
            input[..at].rfind(|character: char| !is_email_local_character(character)).map_or(0, |index| index + 1);
        let mut domain_end = input[at + 1..]
            .find(|character: char| !character.is_ascii_alphanumeric() && !matches!(character, '.' | '-'))
            .map_or(input.len(), |offset| at + 1 + offset);
        while domain_end > at + 1 && input.as_bytes()[domain_end - 1] == b'.' {
            domain_end -= 1;
        }
        let local = &input[local_start..at];
        let domain = &input[at + 1..domain_end];
        let valid = !local.is_empty()
            && !local.starts_with('.')
            && !local.ends_with('.')
            && domain.contains('.')
            && !domain.starts_with('.')
            && !domain.ends_with('.')
            && domain.split('.').all(|part| !part.is_empty());
        if valid {
            output.push_str(&input[cursor..local_start]);
            output.push_str("[REDACTED]");
            cursor = domain_end;
            search = domain_end;
        } else {
            search = at + 1;
        }
    }
    output.push_str(&input[cursor..]);
    output
}

fn is_email_local_character(character: char) -> bool {
    character.is_ascii_alphanumeric() || ".!#$%&'*+/=?^_`{|}~-".contains(character)
}

fn is_sensitive_key(key: &str) -> bool {
    ["token", "password", "secret", "apikey", "authorization", "cookie"].iter().any(|needle| key.contains(needle))
}

#[cfg(test)]
mod tests {
    use super::{
        Observability, OtlpSignal, OtlpTarget, PostHogConfig, posthog_batch, redact_diagnostic,
        sanitize_posthog_exception,
    };
    use serde_json::{Value, json};
    use std::collections::HashMap;

    fn raw(pairs: &[(&str, &str)]) -> HashMap<String, String> {
        pairs.iter().map(|(key, value)| ((*key).to_owned(), (*value).to_owned())).collect()
    }

    #[test]
    fn posthog_configuration_requires_a_valid_key_and_http_url() {
        let missing_key = raw(&[("POSTHOG_URL", "https://eu.i.posthog.com")]);
        assert!(PostHogConfig::from_raw(&missing_key).is_none());

        let unsupported_key =
            raw(&[("POSTHOG_API_KEY", "phx_project_key"), ("POSTHOG_URL", "https://eu.i.posthog.com")]);
        assert!(PostHogConfig::from_raw(&unsupported_key).is_none());

        let invalid_url = raw(&[
            ("POSTHOG_API_KEY", "phc_project_key"),
            ("POSTHOG_URL", "https://user:password@eu.i.posthog.com/path?token=secret"),
        ]);
        assert!(PostHogConfig::from_raw(&invalid_url).is_none());

        let valid = raw(&[
            ("POSTHOG_API_KEY", "phc_project_key"),
            ("POSTHOG_URL", "https://eu.i.posthog.com/"),
            ("POSTHOG_CAPTURE_MODE", "v1"),
        ]);
        let config = PostHogConfig::from_raw(&valid).expect("valid PostHog config");
        assert_eq!(config.api_key(), "phc_project_key");
        assert_eq!(config.capture_url().as_str(), "https://eu.i.posthog.com/i/v1/analytics/events");
    }

    #[test]
    fn invalid_posthog_capture_mode_uses_v0() {
        let valid = raw(&[
            ("POSTHOG_API_KEY", "phc_project_key"),
            ("POSTHOG_URL", "https://eu.i.posthog.com"),
            ("POSTHOG_CAPTURE_MODE", "unexpected"),
        ]);
        let config = PostHogConfig::from_raw(&valid).expect("valid PostHog config");
        assert_eq!(config.capture_url().as_str(), "https://eu.i.posthog.com/batch/");
    }

    #[test]
    fn capture_modes_use_their_distinct_batch_timestamp_fields() {
        let v0 = PostHogConfig::from_raw(&raw(&[
            ("POSTHOG_API_KEY", "phc_project_key"),
            ("POSTHOG_URL", "https://eu.i.posthog.com"),
        ]))
        .unwrap();
        let v0_body = posthog_batch(&v0, vec![json!({"event": "$exception"})], "sent-time");
        assert_eq!(v0_body["sent_at"], "sent-time");
        assert!(v0_body.get("created_at").is_none());
        assert_eq!(v0_body.as_object().unwrap().len(), 3);

        let v1 = PostHogConfig::from_raw(&raw(&[
            ("POSTHOG_API_KEY", "phc_project_key"),
            ("POSTHOG_URL", "https://eu.i.posthog.com"),
            ("POSTHOG_CAPTURE_MODE", "v1"),
        ]))
        .unwrap();
        let v1_body = posthog_batch(&v1, vec![json!({"event": "$exception"})], "created-time");
        assert_eq!(v1_body["created_at"], "created-time");
        assert!(v1_body.get("sent_at").is_none());
        assert!(v1_body.get("api_key").is_none());
        assert_eq!(v1_body.as_object().unwrap().len(), 2);
    }

    #[test]
    fn observability_flags_and_invalid_sample_rate_follow_nonfatal_defaults() {
        let disabled = Observability::new(
            &raw(&[("OBSERVABILITY_ENABLED", "True"), ("OBSERVABILITY_SAMPLE_RATE", "1.5")]),
            reqwest::Client::new(),
        );
        assert!(!disabled.enabled);
        assert_eq!(disabled.sample_rate, 0.1);

        let enabled = Observability::new(
            &raw(&[("OBSERVABILITY_ENABLED", "true"), ("OBSERVABILITY_SAMPLE_RATE", "0.75")]),
            reqwest::Client::new(),
        );
        assert!(enabled.enabled);
        assert_eq!(enabled.sample_rate, 0.75);

        let invalid_rate = Observability::new(
            &raw(&[("OBSERVABILITY_ENABLED", "true"), ("OBSERVABILITY_SAMPLE_RATE", "1.5")]),
            reqwest::Client::new(),
        );
        assert!(!invalid_rate.enabled);
        assert_eq!(invalid_rate.sample_rate, 0.1);

        let whitespace = Observability::new(
            &raw(&[("OBSERVABILITY_ENABLED", "true"), ("OBSERVABILITY_SAMPLE_RATE", " ")]),
            reqwest::Client::new(),
        );
        assert!(whitespace.enabled);
        assert_eq!(whitespace.sample_rate, 0.0);
    }

    #[test]
    fn custom_otlp_target_never_contains_the_posthog_api_key() {
        let vars = raw(&[
            ("POSTHOG_API_KEY", "phc_do_not_forward_this"),
            ("POSTHOG_URL", "https://eu.i.posthog.com/"),
            ("OTEL_EXPORTER_OTLP_ENDPOINT", "https://collector.example/v1/"),
        ]);
        let posthog = PostHogConfig::from_raw(&vars);
        let target = OtlpTarget::from_raw(&vars, posthog.as_ref()).expect("custom OTLP target");
        assert_eq!(target.endpoint(OtlpSignal::Traces).as_str(), "https://collector.example/v1/v1/traces");
        assert!(!target.endpoint(OtlpSignal::Traces).as_str().contains("phc_do_not_forward_this"));
    }

    #[test]
    fn posthog_otlp_fallback_uses_the_i_prefix() {
        let vars = raw(&[("POSTHOG_API_KEY", "phc_project_key"), ("POSTHOG_URL", "https://eu.i.posthog.com/")]);
        let posthog = PostHogConfig::from_raw(&vars);
        let target = OtlpTarget::from_raw(&vars, posthog.as_ref()).expect("PostHog OTLP fallback");
        assert_eq!(target.endpoint(OtlpSignal::Traces).as_str(), "https://eu.i.posthog.com/i/v1/traces");
        assert_eq!(target.endpoint(OtlpSignal::Logs).as_str(), "https://eu.i.posthog.com/i/v1/logs");
        assert_eq!(target.endpoint(OtlpSignal::Metrics).as_str(), "https://eu.i.posthog.com/i/v1/metrics");
    }

    #[test]
    fn posthog_exception_projection_drops_unknown_fields_and_redacts_diagnostics() {
        let input = json!({
            "event": "$exception",
            "distinct_id": "fresh-id",
            "timestamp": "2026-12-07T00:00:00.000Z",
            "uuid": "event-id",
            "unapproved_top_level": "drop me",
            "properties": {
                "$exception_level": "error",
                "$process_person_profile": false,
                "service": "pusher",
                "environment": "production",
                "release": "r1",
                "trace_id": "trace-id",
                "entryPoint": "pusher.error",
                "unapproved_property": "drop me",
                "$exception_list": [{
                    "type": "Error",
                    "value": "failed https://example.test/path?token=private#fragment Bearer abc.def alice@example.test password=secret Authorization: Bearer auth-secret Cookie: cookie-secret eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1In0.signature token=token-secret secret=secret-value api_key=api-secret",
                    "mechanism": {"type": "generic", "handled": false, "unapproved": "drop me"},
                    "stacktrace": {"type": "raw", "frames": [{
                        "filename": "src/main.rs",
                        "function": "run",
                        "module": "wa_server",
                        "lineno": 42,
                        "colno": 3,
                        "in_app": true,
                        "platform": "native",
                        "chunk_id": "chunk-a",
                        "locals": {"password": "secret"}
                    }], "unapproved": "drop me"},
                    "unapproved_exception_field": "drop me"
                }]
            }
        });

        let sanitized = sanitize_posthog_exception(&input);
        assert_eq!(sanitized["event"], "$exception");
        assert!(sanitized.get("unapproved_top_level").is_none());
        assert!(sanitized["properties"].get("unapproved_property").is_none());
        let exception = &sanitized["properties"]["$exception_list"][0];
        assert!(exception.get("unapproved_exception_field").is_none());
        assert!(exception["mechanism"].get("unapproved").is_none());
        assert!(exception["stacktrace"].get("unapproved").is_none());
        assert!(exception["stacktrace"]["frames"][0].get("locals").is_none());
        assert_eq!(exception["stacktrace"]["frames"][0]["lineno"], 42);
        let value = exception["value"].as_str().expect("sanitized message");
        for secret in [
            "private",
            "fragment",
            "abc.def",
            "alice@example.test",
            "password=secret",
            "auth-secret",
            "cookie-secret",
            "eyJhbGciOiJIUzI1NiJ9",
            "token-secret",
            "secret-value",
            "api-secret",
        ] {
            assert!(!value.contains(secret), "diagnostic leaked {secret}: {value}");
        }
    }

    #[test]
    fn diagnostic_redaction_strips_url_credentials_and_preserves_safe_diagnostics() {
        let quoted_url = r#"GET "https://alice:private@example.test:8443/path?token=query-secret#fragment""#;
        assert_eq!(redact_diagnostic(quoted_url), r#"GET "https://example.test:8443/path""#,);

        let parenthesized_wss = "(wss://admin.konclui.com:8443/ws?ticket=private#fragment)";
        assert_eq!(redact_diagnostic(parenthesized_wss), "(wss://admin.konclui.com:8443/ws)",);

        let websocket_url = "ws://alice:private@example.test:8443/path?token=query-secret#fragment";
        assert_eq!(redact_diagnostic(websocket_url), "ws://example.test:8443/path");

        let uppercase_https = "HTTPS://alice:private@example.test:8443/path?token=query-secret#fragment";
        assert_eq!(redact_diagnostic(uppercase_https), "HTTPS://example.test:8443/path");

        let safe_diagnostics = "konclui-1.2.3 1.25.3-hotfix admin.konclui.com:443";
        assert_eq!(redact_diagnostic(safe_diagnostics), safe_diagnostics);
    }

    #[test]
    fn diagnostic_redaction_removes_basic_cookie_and_assignment_secrets() {
        let cases: &[(&str, &[&str])] = &[
            ("Authorization: Basic dXNlcjpwYXNz", &["dXNlcjpwYXNz"]),
            ("Cookie: sid=private; refresh=refresh-secret", &["private", "refresh-secret"]),
            ("api_key=phc_private", &["phc_private"]),
            ("password = hunter2", &["hunter2"]),
            ("password =hunter2", &["hunter2"]),
            ("apiKey=ak-secret", &["ak-secret"]),
            ("\"Bearer quoted-secret\"", &["quoted-secret"]),
            ("password: colon-secret", &["colon-secret"]),
            (
                "jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1In0.signature",
                &["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiJ1In0", "signature"],
            ),
        ];

        for (input, secrets) in cases {
            let sanitized = redact_diagnostic(input);
            for secret in *secrets {
                assert!(!sanitized.contains(secret), "diagnostic leaked {secret}: {sanitized}");
            }
        }
    }

    #[test]
    fn non_exception_posthog_events_pass_through_unchanged() {
        let event: Value = json!({
            "event": "ordinary-event",
            "properties": {"arbitrary": {"value": "unchanged"}}
        });
        assert_eq!(sanitize_posthog_exception(&event), event);
    }
}
