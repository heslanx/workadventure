use axum::Json;
use axum::http::StatusCode;
use axum::routing::get;
use axum::{Router, serve};
use serde_json::{Value, json};
use wa_server::admin_api::AdminApi;
use wa_server::config::{Config, Env};
use wa_server::{AppState, router};

fn config(pairs: &[(&str, &str)]) -> Config {
    let values = pairs.iter().map(|(key, value)| ((*key).to_owned(), (*value).to_owned())).collect();
    Config::load(Env::new(values)).unwrap()
}

async fn start(state: AppState) -> (String, tokio::task::JoinHandle<()>) {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let task = tokio::spawn(async move { serve(listener, router(state)).await.unwrap() });
    (format!("http://{address}"), task)
}

async fn admin_map() -> Json<Value> {
    Json(json!({
        "group": "remote-world",
        "mapUrl": "https://maps.test/room.json",
        "metadata": {"enableTutorial": false, "fromAdmin": true}
    }))
}

async fn admin_challenge() -> &'static str {
    "hostname-challenge"
}

#[tokio::test]
async fn map_route_applies_path_overrides_locally_but_keeps_admin_metadata_authoritative() {
    let local_config = config(&[
        ("SECRET_KEY", "test"),
        ("ENABLE_TUTORIAL", "true"),
        (
            "LOCAL_ADMIN_ROOM_METADATA",
            r#"{"/_/global/maps.test/room.json":{"enableTutorial":false,"custom":{"nested":1}}}"#,
        ),
    ]);
    let (local_url, local_task) = start(AppState::new(local_config)).await;
    let play_uri = "https://play.test/_/global/maps.test/room.json?tracking=1#section";
    let local_response: Value = reqwest::Client::new()
        .get(format!("{local_url}/map"))
        .query(&[("playUri", play_uri)])
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(local_response["metadata"], json!({"enableTutorial": false, "custom": {"nested": 1}}));
    local_task.abort();

    let admin_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let admin_address = admin_listener.local_addr().unwrap();
    let admin = Router::new().route("/api/map", get(admin_map));
    let admin_task = tokio::spawn(async move { serve(admin_listener, admin).await.unwrap() });

    let admin_config = config(&[
        ("SECRET_KEY", "test"),
        ("LOCAL_ADMIN_ROOM_METADATA", r#"{"/_/global/maps.test/room.json":{"enableTutorial":true,"fromLocal":true}}"#),
    ]);
    let mut state = AppState::new(admin_config);
    state.admin =
        Some(AdminApi::with(&format!("http://{admin_address}"), "test-admin-token", json!({}), reqwest::Client::new()));
    let (admin_play_url, admin_play_task) = start(state).await;
    let remote_response: Value = reqwest::Client::new()
        .get(format!("{admin_play_url}/map"))
        .query(&[("playUri", play_uri)])
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(remote_response["metadata"], json!({"enableTutorial": false, "fromAdmin": true}));
    assert!(remote_response["metadata"].get("fromLocal").is_none());

    admin_play_task.abort();
    admin_task.abort();
}

#[tokio::test]
async fn map_route_applies_local_metadata_override_for_relative_play_uri() {
    let local_config = config(&[
        ("SECRET_KEY", "test"),
        ("ENABLE_TUTORIAL", "true"),
        (
            "LOCAL_ADMIN_ROOM_METADATA",
            r#"{"/_/global/example.test/map.json":{"enableTutorial":false,"fromRelative":true},"/~/world/room":{"enableTutorial":false,"wamRoom":true}}"#,
        ),
    ]);
    let (local_url, local_task) = start(AppState::new(local_config)).await;
    let client = reqwest::Client::new();

    let global_response: Value = client
        .get(format!("{local_url}/map"))
        .query(&[("playUri", "/_/global/example.test/map.json")])
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(global_response["metadata"], json!({"enableTutorial": false, "fromRelative": true}));

    let wam_response: Value = client
        .get(format!("{local_url}/map"))
        .query(&[("playUri", "/~/world/room?token=1#frag")])
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(wam_response["metadata"], json!({"enableTutorial": false, "wamRoom": true}));

    local_task.abort();
}

#[tokio::test]
async fn custom_hostname_challenge_proxies_admin_result_and_returns_526_on_failure() {
    let (local_url, local_task) = start(AppState::new(config(&[("SECRET_KEY", "test")]))).await;
    let failed = reqwest::get(format!("{local_url}/.well-known/cf-custom-hostname-challenge/token")).await.unwrap();
    assert_eq!(failed.status().as_u16(), 526);
    assert_eq!(failed.text().await.unwrap(), "Fail on challenging hostname");
    local_task.abort();

    let admin_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let admin_address = admin_listener.local_addr().unwrap();
    let admin = Router::new().route("/white-label/cf-challenge", get(admin_challenge));
    let admin_task = tokio::spawn(async move { serve(admin_listener, admin).await.unwrap() });
    let mut state = AppState::new(config(&[("SECRET_KEY", "test")]));
    state.admin =
        Some(AdminApi::with(&format!("http://{admin_address}"), "test-admin-token", json!({}), reqwest::Client::new()));
    let (server_url, server_task) = start(state).await;
    let challenge = reqwest::get(format!("{server_url}/.well-known/cf-custom-hostname-challenge/token")).await.unwrap();
    assert_eq!(challenge.status(), StatusCode::OK);
    assert_eq!(challenge.text().await.unwrap(), "hostname-challenge");
    server_task.abort();
    admin_task.abort();
}
