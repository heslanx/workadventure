use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::body::Bytes;
use axum::extract::State;
use axum::http::{StatusCode, Uri};
use axum::response::IntoResponse;
use axum::routing::{get, post};
use axum::{Json, Router};
use serde_json::{Value, json};
use uuid::Uuid;
use wa_server::config::{Config, Env};
use wa_server::error::{ApiError, ErrorReport};
use wa_server::{AppState, observability};

static PREVIOUS_PANIC_HOOK_CALLS: AtomicUsize = AtomicUsize::new(0);

#[derive(Clone, Default)]
struct Captures(Arc<Mutex<Vec<(String, String)>>>);

async fn capture(State(captures): State<Captures>, uri: Uri, body: Bytes) -> StatusCode {
    captures.0.lock().unwrap().push((uri.path().to_owned(), String::from_utf8(body.to_vec()).unwrap()));
    StatusCode::SERVICE_UNAVAILABLE
}

async fn wait_for_posthog_batches(captures: &Captures, count: usize, timeout: Duration) {
    tokio::time::timeout(timeout, async {
        loop {
            let batch_count = captures.0.lock().unwrap().iter().filter(|(path, _)| path == "/batch/").count();
            if batch_count >= count {
                break;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await
    .expect("PostHog batch flush deadline");
}

fn raw(pairs: &[(&str, String)]) -> Env {
    Env::new(pairs.iter().map(|(key, value)| ((*key).to_owned(), value.clone())).collect())
}

#[tokio::test]
async fn http_errors_and_unhandled_panics_reach_telemetry_without_changing_responses() {
    PREVIOUS_PANIC_HOOK_CALLS.store(0, Ordering::SeqCst);
    let captures = Captures::default();
    let sink_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let sink_address = sink_listener.local_addr().unwrap();
    let sink = Router::new()
        .route("/batch/", post(capture))
        .route("/api/42/envelope/", post(capture))
        .with_state(captures.clone());
    tokio::spawn(async move { axum::serve(sink_listener, sink).await.unwrap() });

    let posthog_url = format!("http://{sink_address}/");
    let sentry_dsn = format!("http://public-key@{sink_address}/42");
    let config = Config::load(raw(&[
        ("SECRET_KEY", "test-key".into()),
        ("POSTHOG_API_KEY", "phc-test-project".into()),
        ("POSTHOG_URL", posthog_url),
        ("SENTRY_DSN_PUSHER", sentry_dsn),
        ("OBSERVABILITY_ENVIRONMENT", "integration-test".into()),
        ("OBSERVABILITY_RELEASE", "release-42".into()),
    ]))
    .unwrap();
    let state = AppState::new(config);
    let observability = state.observability.clone();
    let app = Router::new()
        .route(
            "/test-error",
            get(|| async {
                let response = (StatusCode::BAD_GATEWAY, Json(json!({"reason": "upstream failure"}))).into_response();
                ApiError::new(
                    response,
                    ErrorReport::new(
                        "UpstreamError",
                        "request https://private.example/path?accessToken=hidden#fragment alice@example.test",
                        "pusher.error",
                    ),
                )
            }),
        )
        .route("/plain-server-error", get(|| async { (StatusCode::SERVICE_UNAVAILABLE, "maintenance body") }))
        .layer(axum::middleware::from_fn_with_state(state.clone(), observability::capture_errors))
        .with_state(state);
    let server_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let server_url = format!("http://{}", server_listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(server_listener, app).await.unwrap() });

    let response = reqwest::get(format!("{server_url}/test-error")).await.unwrap();
    assert_eq!(response.status(), StatusCode::BAD_GATEWAY);
    assert_eq!(response.text().await.unwrap(), r#"{"reason":"upstream failure"}"#);
    let plain_error = reqwest::get(format!("{server_url}/plain-server-error")).await.unwrap();
    assert_eq!(plain_error.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(plain_error.text().await.unwrap(), "maintenance body");

    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        PREVIOUS_PANIC_HOOK_CALLS.fetch_add(1, Ordering::SeqCst);
        default_hook(info);
    }));
    observability::install_panic_hook(observability.clone());
    let panic = std::panic::catch_unwind(|| panic!("unhandled Bearer panic-secret"));
    assert!(panic.is_err());
    assert_eq!(PREVIOUS_PANIC_HOOK_CALLS.load(Ordering::SeqCst), 1);

    observability.flush().await;
    let received = captures.0.lock().unwrap().clone();
    let posthog = received.iter().find(|(path, _)| path == "/batch/").expect("PostHog request");
    let batch: Value = serde_json::from_str(&posthog.1).unwrap();
    assert_eq!(batch["api_key"], "phc-test-project");
    assert_eq!(batch["batch"].as_array().unwrap().len(), 3);
    let http_error = batch["batch"]
        .as_array()
        .unwrap()
        .iter()
        .find(|event| event["properties"]["$exception_list"][0]["type"] == "HttpError")
        .expect("generic 5xx report");
    assert_eq!(http_error["properties"]["$exception_list"][0]["value"], "HTTP 503 response");
    for event in batch["batch"].as_array().unwrap() {
        assert_eq!(event["event"], "$exception");
        assert_eq!(Uuid::parse_str(event["distinct_id"].as_str().unwrap()).unwrap().get_version_num(), 4);
        assert_eq!(Uuid::parse_str(event["uuid"].as_str().unwrap()).unwrap().get_version_num(), 7);
        assert_eq!(event["properties"]["$process_person_profile"], false);
        assert_eq!(event["properties"]["service"], "pusher");
        assert_eq!(event["properties"]["environment"], "integration-test");
        assert_eq!(event["properties"]["release"], "release-42");
        assert_eq!(event["properties"]["entryPoint"], "pusher.error");
        let exception = &event["properties"]["$exception_list"][0];
        let diagnostic = exception["value"].as_str().unwrap();
        assert!(!diagnostic.contains("hidden"));
        assert!(!diagnostic.contains("fragment"));
        assert!(!diagnostic.contains("alice@example.test"));
        assert!(!diagnostic.contains("panic-secret"));
        assert_eq!(event["properties"]["$lib"], "posthog-node");
        assert_eq!(event["properties"]["$lib_version"], "5.70.0");
        assert_eq!(event["properties"]["$geoip_disable"], true);
    }

    let sentry_events = received.iter().filter(|(path, _)| path == "/api/42/envelope/").collect::<Vec<_>>();
    assert_eq!(sentry_events.len(), 3);
    for (_, envelope) in sentry_events {
        let mut lines = envelope.splitn(4, '\n');
        let envelope_id = lines.next().unwrap();
        let header: Value = serde_json::from_str(lines.next().unwrap()).unwrap();
        let item: Value = serde_json::from_str(lines.next().unwrap()).unwrap();
        let event: Value = serde_json::from_str(lines.next().unwrap()).unwrap();
        assert!(header["sent_at"].as_str().unwrap().ends_with('Z'));
        assert_eq!(item["type"], "event");
        assert_eq!(item["length"].as_u64().unwrap() as usize, serde_json::to_vec(&event).unwrap().len());
        assert_eq!(event["event_id"], envelope_id);
        assert_eq!(event["exception"]["values"][0]["mechanism"]["handled"], true);
        if event["exception"]["values"][0]["type"] == "UpstreamError" {
            let forwarded = event["exception"]["values"][0]["value"].as_str().unwrap();
            assert!(forwarded.contains("hidden"));
            assert!(forwarded.contains("alice@example.test"));
        }
    }

    let duplicate = ErrorReport::new("DuplicateError", "same report", "pusher.error");
    observability.capture(duplicate.clone());
    observability.capture(duplicate);
    observability.flush().await;
    let deduplicated = captures.0.lock().unwrap().clone();
    let duplicate_batch = deduplicated
        .iter()
        .filter(|(path, _)| path == "/batch/")
        .nth(1)
        .map(|(_, body)| serde_json::from_str::<Value>(body).unwrap())
        .expect("deduplicated PostHog batch");
    assert_eq!(duplicate_batch["batch"].as_array().unwrap().len(), 1);
    assert_eq!(deduplicated.iter().filter(|(path, _)| path == "/api/42/envelope/").count(), 4);

    for _ in 0..20 {
        observability.capture(ErrorReport::new("BatchError", "threshold event", "pusher.error"));
    }
    wait_for_posthog_batches(&captures, 3, Duration::from_secs(2)).await;
    let batches = captures
        .0
        .lock()
        .unwrap()
        .iter()
        .filter(|(path, _)| path == "/batch/")
        .map(|(_, body)| serde_json::from_str::<Value>(body).unwrap())
        .collect::<Vec<_>>();
    assert_eq!(batches[2]["batch"].as_array().unwrap().len(), 20);

    let (shutdown, receiver) = tokio::sync::watch::channel(false);
    let flusher = observability.clone().spawn(receiver);
    observability.capture(ErrorReport::new("TimerError", "interval event", "pusher.error"));
    wait_for_posthog_batches(&captures, 4, Duration::from_secs(12)).await;
    shutdown.send(true).unwrap();
    flusher.await.unwrap();
    let batches = captures
        .0
        .lock()
        .unwrap()
        .iter()
        .filter(|(path, _)| path == "/batch/")
        .map(|(_, body)| serde_json::from_str::<Value>(body).unwrap())
        .collect::<Vec<_>>();
    assert_eq!(batches[3]["batch"].as_array().unwrap().len(), 1);
}
