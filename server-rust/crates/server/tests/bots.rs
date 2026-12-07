//! End to end, through real WebSockets: headless clients against the server started in-process.

use std::collections::HashSet;
use std::time::Duration;

use wa_bot::{Bot, Inbox, Incoming, Options, Sub, Top};
use wa_proto::messages as pb;
use wa_server::config::{Config, Env};
use wa_server::{AppState, router};

const SCREEN: (i32, i32, i32, i32) = (0, 0, 1000, 1000);
const MEDIA: [&str; 3] = ["cameraState", "microphoneState", "screenSharingState"];
const WAIT: Duration = Duration::from_secs(5);

async fn start() -> String {
    start_with(&[("SECRET_KEY", "test")]).await.0
}

/// The server and its map-storage listener.
async fn start_with(vars: &[(&str, &str)]) -> (String, String) {
    let (play, maps, _) = start_state(vars).await;
    (play, maps)
}

async fn start_state(vars: &[(&str, &str)]) -> (String, String, AppState) {
    let config = Config::load(Env::new(vars.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect())).unwrap();
    let state = AppState::new(config);
    let play = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let maps = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let urls = (format!("http://{}", play.local_addr().unwrap()), format!("http://{}", maps.local_addr().unwrap()));
    let map_storage = wa_server::map_storage::router(state.clone());
    let app = router(state.clone());
    tokio::spawn(async move { axum::serve(play, app).await });
    tokio::spawn(async move { axum::serve(maps, map_storage).await });
    (urls.0, urls.1, state)
}

async fn bot(server: &str, room: &str, name: &str, x: i32, y: i32) -> (Bot, Inbox) {
    let (bot, stream) = Bot::connect(Options {
        server: server.into(),
        room_url: room.into(),
        name: name.into(),
        x,
        y,
        viewport: SCREEN,
        availability: 1,
        token: None,
        tab_id: None,
        connection_id: None,
    })
    .await
    .unwrap();
    (bot, Inbox::spawn(stream))
}

#[allow(clippy::too_many_arguments)]
async fn bot_with_ids(
    server: &str,
    room: &str,
    name: &str,
    x: i32,
    y: i32,
    token: String,
    tab_id: &str,
    connection_id: &str,
) -> (Bot, Inbox) {
    let (bot, stream) = Bot::connect(Options {
        server: server.into(),
        room_url: room.into(),
        name: name.into(),
        x,
        y,
        viewport: SCREEN,
        availability: 1,
        token: Some(token),
        tab_id: Some(tab_id.into()),
        connection_id: Some(connection_id.into()),
    })
    .await
    .unwrap();
    (bot, Inbox::spawn(stream))
}

async fn start_with_avatar_admin() -> (String, std::sync::Arc<parking_lot::Mutex<Vec<String>>>) {
    use axum::extract::RawQuery;
    use std::sync::atomic::{AtomicUsize, Ordering};

    let woka_queries = std::sync::Arc::new(parking_lot::Mutex::new(Vec::new()));
    let query_log = woka_queries.clone();
    let next_user = std::sync::Arc::new(AtomicUsize::new(0));
    let next_access = next_user.clone();
    let catalog = serde_json::json!({
        "woka": {"collections": [{"textures": [{"id": "shared", "url": "/first-shared.png"}]}]},
        "body": {"collections": [{"textures": [
            {"id": "body", "url": "/body.png"},
            {"id": "shared", "url": "/later-shared.png"}
        ]}]},
        "eyes": {"collections": [{"textures": [{"id": "eyes", "url": "/eyes.png"}]}]}
    });
    let app = axum::Router::new()
        .route(
            "/api/room/access",
            axum::routing::get(move || {
                let id = next_access.fetch_add(1, Ordering::SeqCst) + 1;
                async move {
                    axum::Json(serde_json::json!({
                        "status": "ok", "email": null, "userUuid": format!("avatar-user-{id}"), "tags": [],
                        "visitCardUrl": null, "isCharacterTexturesValid": true,
                        "characterTextures": [{"id": "initial", "url": "/initial.png"}],
                        "isCompanionTextureValid": true, "world": "acme", "userRoomToken": "", "canEdit": false
                    }))
                }
            }),
        )
        .route(
            "/api/map",
            axum::routing::get(|| async {
                axum::Json(serde_json::json!({"group": "acme", "mapUrl": "http://maps.test/m.json"}))
            }),
        )
        .route(
            "/api/woka/list",
            axum::routing::get(move |RawQuery(query): RawQuery| {
                if let Some(query) = query {
                    query_log.lock().push(query);
                }
                let catalog = catalog.clone();
                async move { axum::Json(catalog) }
            }),
        );
    let admin_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let admin_url = format!("http://{}", admin_listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(admin_listener, app).await.unwrap() });

    let config = Config::load(Env::new([("SECRET_KEY".to_owned(), "test".to_owned())].into_iter().collect())).unwrap();
    let mut state = AppState::new(config);
    state.admin = Some(wa_server::admin_api::AdminApi::with(
        &admin_url,
        "admin-token",
        serde_json::json!({"api/woka/list": "v1"}),
        reqwest::Client::new(),
    ));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let server = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, router(state)).await.unwrap() });
    (server, woka_queries)
}

async fn start_with_gated_avatar_admin() -> (
    String,
    std::sync::Arc<tokio::sync::Semaphore>,
    std::sync::Arc<tokio::sync::Notify>,
    std::sync::Arc<std::sync::atomic::AtomicUsize>,
) {
    use std::sync::atomic::{AtomicUsize, Ordering};

    let gate = std::sync::Arc::new(tokio::sync::Semaphore::new(0));
    let started = std::sync::Arc::new(tokio::sync::Notify::new());
    let calls = std::sync::Arc::new(AtomicUsize::new(0));
    let gate_admin = gate.clone();
    let started_admin = started.clone();
    let calls_admin = calls.clone();
    let next_user = std::sync::Arc::new(AtomicUsize::new(0));
    let next_access = next_user.clone();
    let catalog = serde_json::json!({
        "body": {"collections": [{"textures": [{"id": "body", "url": "/body.png"}]}]},
        "eyes": {"collections": [{"textures": [{"id": "eyes", "url": "/eyes.png"}]}]}
    });
    let app = axum::Router::new()
        .route(
            "/api/room/access",
            axum::routing::get(move || {
                let id = next_access.fetch_add(1, Ordering::SeqCst) + 1;
                async move {
                    axum::Json(serde_json::json!({
                        "status": "ok", "email": null, "userUuid": format!("gated-user-{id}"), "tags": [],
                        "visitCardUrl": null, "isCharacterTexturesValid": true, "characterTextures": [],
                        "isCompanionTextureValid": true, "world": "acme", "userRoomToken": "", "canEdit": false
                    }))
                }
            }),
        )
        .route(
            "/api/map",
            axum::routing::get(|| async {
                axum::Json(serde_json::json!({"group": "acme", "mapUrl": "http://maps.test/m.json"}))
            }),
        )
        .route(
            "/api/woka/list",
            axum::routing::get(move || {
                let call = calls_admin.fetch_add(1, Ordering::SeqCst);
                let gate = gate_admin.clone();
                let started = started_admin.clone();
                let catalog = catalog.clone();
                async move {
                    if call == 0 {
                        started.notify_one();
                        let permit = gate.acquire().await.unwrap();
                        permit.forget();
                    }
                    axum::Json(catalog)
                }
            }),
        );
    let admin_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let admin_url = format!("http://{}", admin_listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(admin_listener, app).await.unwrap() });

    let config = Config::load(Env::new([("SECRET_KEY".to_owned(), "test".to_owned())].into_iter().collect())).unwrap();
    let mut state = AppState::new(config);
    state.admin = Some(wa_server::admin_api::AdminApi::with(
        &admin_url,
        "admin-token",
        serde_json::json!({"api/woka/list": "v1"}),
        reqwest::Client::new(),
    ));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let server = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, router(state)).await.unwrap() });
    (server, gate, started, calls)
}

fn private_event(m: &Incoming) -> Option<(&pb::SpaceUser, &pb::private_space_event::Event)> {
    match m {
        Incoming::Sub(Sub::PrivateEvent(e)) => Some((e.sender.as_ref()?, e.space_event.as_ref()?.event.as_ref()?)),
        _ => None,
    }
}

fn player_details_variable_message(message: &Incoming, name: &str) -> Option<pb::SetPlayerVariableMessage> {
    match message {
        Incoming::Sub(Sub::PlayerDetailsUpdatedMessage(update)) => {
            update.details.as_ref()?.set_variable.as_ref().filter(|variable| variable.name == name).cloned()
        }
        _ => None,
    }
}

fn player_details_variable(message: &Incoming, name: &str) -> Option<String> {
    player_details_variable_message(message, name).map(|variable| variable.value)
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn avatar_resolution_updates_zone_and_space_snapshots_and_filters_client_masks() {
    use pb::client_to_server_message::Message as M;

    let (server, woka_queries) = start_with_avatar_admin().await;
    let room = "http://play.test/avatar-slice";
    let (mut alice, mut alice_inbox) = bot(&server, room, "Alice", 100, 100).await;
    let (mut bob, mut bob_inbox) = bot(&server, room, "Bob", 200, 100).await;
    let alice_id = alice.user_id;
    let alice_space_user_id = alice.space_user_id();
    let space = "avatar-space";

    let alice_join = alice.join_space(space, &["cameraState", "showVoiceIndicator"]).await.unwrap();
    alice_inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Top(Top::AnswerMessage(answer))
                if answer.id == alice_join
                    && matches!(answer.answer.as_ref(), Some(pb::answer_message::Answer::JoinSpaceAnswer(_))))
            .then_some(())
        })
        .await
        .unwrap();
    alice.watch_space(space).await.unwrap();
    let bob_join = bob.join_space(space, &["cameraState", "showVoiceIndicator"]).await.unwrap();
    bob_inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Top(Top::AnswerMessage(answer))
                if answer.id == bob_join
                    && matches!(answer.answer.as_ref(), Some(pb::answer_message::Answer::JoinSpaceAnswer(_))))
            .then_some(())
        })
        .await
        .unwrap();
    bob.watch_space(space).await.unwrap();

    let request = serde_json::json!({"requestId": "avatar-ok", "textureIds": ["body", "shared"]}).to_string();
    alice
        .send(M::SetPlayerDetailsMessage(pb::SetPlayerDetailsMessage {
            set_variable: Some(pb::SetPlayerVariableMessage {
                name: "konclui.avatar".into(),
                value: request,
                public: true,
                persist: true,
                scope: pb::set_player_variable_message::Scope::World as i32,
                ..Default::default()
            }),
            ..Default::default()
        }))
        .await
        .unwrap();

    let ack = alice_inbox
        .expect(WAIT, |message| {
            player_details_variable(message, "konclui.avatar.ack").filter(|value| {
                serde_json::from_str::<serde_json::Value>(value).is_ok_and(|v| v["requestId"] == "avatar-ok")
            })
        })
        .await
        .unwrap();
    let expected = serde_json::json!([
        {"id": "body", "url": "/body.png"},
        {"id": "shared", "url": "/first-shared.png"}
    ]);
    let ack: serde_json::Value = serde_json::from_str(&ack).unwrap();
    assert_eq!(ack["requestId"], "avatar-ok");
    assert_eq!(ack["textures"], expected);

    let public_variable =
        bob_inbox.expect(WAIT, |message| player_details_variable_message(message, "konclui.avatar")).await.unwrap();
    assert_eq!(serde_json::from_str::<serde_json::Value>(&public_variable.value).unwrap(), expected);
    assert!(public_variable.public);
    assert!(!public_variable.persist);
    assert_eq!(public_variable.scope, pb::set_player_variable_message::Scope::Room as i32);
    let snapshot = bob_inbox
        .expect(WAIT, |message| match message {
            Incoming::Sub(Sub::UserJoinedMessage(user))
                if user.user_id == alice_id
                    && user.character_textures.iter().map(|texture| texture.id.as_str()).collect::<Vec<_>>()
                        == ["body", "shared"] =>
            {
                Some(user.clone())
            }
            _ => None,
        })
        .await
        .unwrap();
    assert!(snapshot.variables.iter().any(|(name, _)| name == "konclui.avatar"));
    let texture_update = bob_inbox
        .expect(WAIT, |message| match message {
            Incoming::Sub(Sub::UpdateSpaceUserMessage(update))
                if update.space_name == space
                    && update.update_mask.as_ref().is_some_and(|mask| mask.paths == ["characterTextures"]) =>
            {
                update.user.clone()
            }
            _ => None,
        })
        .await
        .unwrap();
    assert_eq!(texture_update.space_user_id, alice_space_user_id);
    assert_eq!(
        texture_update.character_textures.iter().map(|texture| texture.id.as_str()).collect::<Vec<_>>(),
        ["body", "shared"]
    );

    let later_space = "space-joined-after-avatar";
    let alice_join = alice.join_space(later_space, &[]).await.unwrap();
    alice_inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Top(Top::AnswerMessage(answer))
                if answer.id == alice_join
                    && matches!(answer.answer.as_ref(), Some(pb::answer_message::Answer::JoinSpaceAnswer(_))))
            .then_some(())
        })
        .await
        .unwrap();
    alice.watch_space(later_space).await.unwrap();
    let bob_join = bob.join_space(later_space, &[]).await.unwrap();
    bob_inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Top(Top::AnswerMessage(answer))
                if answer.id == bob_join
                    && matches!(answer.answer.as_ref(), Some(pb::answer_message::Answer::JoinSpaceAnswer(_))))
            .then_some(())
        })
        .await
        .unwrap();
    bob.watch_space(later_space).await.unwrap();
    let later_users = bob_inbox
        .expect(WAIT, |message| match message {
            Incoming::Sub(Sub::InitSpaceUsersMessage(update)) if update.space_name == later_space => {
                Some(update.users.clone())
            }
            _ => None,
        })
        .await
        .unwrap();
    let alice_later = later_users.iter().find(|user| user.space_user_id == alice_space_user_id).unwrap();
    assert_eq!(
        alice_later.character_textures.iter().map(|texture| texture.id.as_str()).collect::<Vec<_>>(),
        ["body", "shared"]
    );

    alice
        .send(M::SetPlayerDetailsMessage(pb::SetPlayerDetailsMessage {
            show_voice_indicator: Some(true),
            ..Default::default()
        }))
        .await
        .unwrap();
    let voice = bob_inbox
        .expect(WAIT, |message| match message {
            Incoming::Sub(Sub::UpdateSpaceUserMessage(update))
                if update.space_name == space
                    && update.update_mask.as_ref().is_some_and(|mask| mask.paths == ["showVoiceIndicator"]) =>
            {
                update.user.clone()
            }
            _ => None,
        })
        .await
        .unwrap();
    assert!(voice.show_voice_indicator);
    assert_eq!(voice.space_user_id, alice_space_user_id);

    alice
        .send(M::UpdateSpaceUserMessage(pb::UpdateSpaceUserMessage {
            space_name: space.into(),
            user: Some(pb::SpaceUser {
                space_user_id: "forged-id".into(),
                name: "forged name".into(),
                camera_state: true,
                availability_status: 3,
                character_textures: vec![pb::CharacterTextureMessage { id: "forged".into(), url: "/forged".into() }],
                ..Default::default()
            }),
            update_mask: Some(prost_types::FieldMask {
                paths: ["cameraState", "availabilityStatus", "characterTextures", "name", "unknownField"]
                    .map(str::to_owned)
                    .to_vec(),
            }),
        }))
        .await
        .unwrap();
    let masked = bob_inbox
        .expect(WAIT, |message| match message {
            Incoming::Sub(Sub::UpdateSpaceUserMessage(update))
                if update.space_name == space
                    && update.update_mask.as_ref().is_some_and(|mask| mask.paths == ["cameraState"]) =>
            {
                update.user.clone()
            }
            _ => None,
        })
        .await
        .unwrap();
    assert_eq!(masked.space_user_id, alice_space_user_id);
    assert!(masked.camera_state);
    assert!(masked.name.is_empty());
    assert_eq!(masked.availability_status, 0);
    assert!(masked.character_textures.is_empty());

    bob_inbox.clear();
    alice
        .send(M::UpdateSpaceUserMessage(pb::UpdateSpaceUserMessage {
            space_name: space.into(),
            user: Some(pb::SpaceUser { camera_state: false, ..Default::default() }),
            update_mask: None,
        }))
        .await
        .unwrap();
    assert!(
        bob_inbox
            .expect(Duration::from_millis(100), |message| match message {
                Incoming::Sub(Sub::UpdateSpaceUserMessage(update)) if update.space_name == space => Some(()),
                _ => None,
            })
            .await
            .is_err()
    );

    alice
        .send(M::UpdateSpaceUserMessage(pb::UpdateSpaceUserMessage {
            space_name: space.into(),
            user: None,
            update_mask: Some(prost_types::FieldMask { paths: vec!["cameraState".into()] }),
        }))
        .await
        .unwrap();
    assert!(
        bob_inbox
            .expect(Duration::from_millis(100), |message| match message {
                Incoming::Sub(Sub::UpdateSpaceUserMessage(update)) if update.space_name == space => Some(()),
                _ => None,
            })
            .await
            .is_err()
    );

    alice
        .send(M::SetPlayerDetailsMessage(pb::SetPlayerDetailsMessage {
            chat_id: Some("ordinary-details-survive".into()),
            set_variable: Some(pb::SetPlayerVariableMessage {
                name: "konclui.avatar".into(),
                value: serde_json::json!({"requestId": "bad-list", "textureIds": []}).to_string(),
                ..Default::default()
            }),
            ..Default::default()
        }))
        .await
        .unwrap();
    let rejected = alice_inbox
        .expect(WAIT, |message| {
            player_details_variable(message, "konclui.avatar.ack").filter(|value| {
                serde_json::from_str::<serde_json::Value>(value).is_ok_and(|v| v["requestId"] == "bad-list")
            })
        })
        .await
        .unwrap();
    let rejected: serde_json::Value = serde_json::from_str(&rejected).unwrap();
    assert_eq!(rejected, serde_json::json!({"requestId": "bad-list"}));
    bob_inbox
        .expect(WAIT, |message| match message {
            Incoming::Sub(Sub::PlayerDetailsUpdatedMessage(update))
                if update.details.as_ref().and_then(|details| details.chat_id.as_deref())
                    == Some("ordinary-details-survive") =>
            {
                Some(())
            }
            _ => None,
        })
        .await
        .unwrap();
    assert_eq!(woka_queries.lock().len(), 1, "invalid texture arrays must not query the catalog");
    alice
        .send(M::SetPlayerDetailsMessage(pb::SetPlayerDetailsMessage {
            set_variable: Some(pb::SetPlayerVariableMessage {
                name: "konclui.avatar".into(),
                value: serde_json::json!({"requestId": "unknown-id", "textureIds": ["not-in-catalog"]}).to_string(),
                ..Default::default()
            }),
            ..Default::default()
        }))
        .await
        .unwrap();
    let unknown = alice_inbox
        .expect(WAIT, |message| {
            player_details_variable(message, "konclui.avatar.ack").filter(|value| {
                serde_json::from_str::<serde_json::Value>(value).is_ok_and(|v| v["requestId"] == "unknown-id")
            })
        })
        .await
        .unwrap();
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&unknown).unwrap(),
        serde_json::json!({"requestId": "unknown-id"})
    );
    {
        let queries = woka_queries.lock();
        assert_eq!(queries.len(), 2);
        assert!(queries[0].contains("roomUrl=http%3A%2F%2Fplay.test%2Favatar-slice"), "{}", queries[0]);
        assert!(queries[0].contains("uuid=avatar-user-1"), "{}", queries[0]);
    }
    assert!(bob_inbox.seen().iter().all(|message| player_details_variable(message, "konclui.avatar.ack").is_none()));

    alice.close().await;
    bob.close().await;
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_new_avatar_request_rejects_the_old_lookup_and_ignores_its_late_result() {
    use pb::client_to_server_message::Message as M;

    let (server, gate, started, calls) = start_with_gated_avatar_admin().await;
    let room = "http://play.test/avatar-stale";
    let (mut alice, mut alice_inbox) = bot(&server, room, "Alice", 100, 100).await;
    let (bob, mut bob_inbox) = bot(&server, room, "Bob", 200, 100).await;
    let alice_id = alice.user_id;

    alice
        .send(M::SetPlayerDetailsMessage(pb::SetPlayerDetailsMessage {
            set_variable: Some(pb::SetPlayerVariableMessage {
                name: "konclui.avatar".into(),
                value: serde_json::json!({"requestId": "old", "textureIds": ["body"]}).to_string(),
                ..Default::default()
            }),
            ..Default::default()
        }))
        .await
        .unwrap();
    started.notified().await;
    alice
        .send(M::SetPlayerDetailsMessage(pb::SetPlayerDetailsMessage {
            set_variable: Some(pb::SetPlayerVariableMessage {
                name: "konclui.avatar".into(),
                value: serde_json::json!({"requestId": "new", "textureIds": ["eyes"]}).to_string(),
                ..Default::default()
            }),
            ..Default::default()
        }))
        .await
        .unwrap();

    let old_ack = alice_inbox
        .expect(WAIT, |message| {
            player_details_variable(message, "konclui.avatar.ack")
                .filter(|value| serde_json::from_str::<serde_json::Value>(value).is_ok_and(|v| v["requestId"] == "old"))
        })
        .await
        .unwrap();
    assert_eq!(serde_json::from_str::<serde_json::Value>(&old_ack).unwrap(), serde_json::json!({"requestId": "old"}));
    let new_ack = alice_inbox
        .expect(WAIT, |message| {
            player_details_variable(message, "konclui.avatar.ack")
                .filter(|value| serde_json::from_str::<serde_json::Value>(value).is_ok_and(|v| v["requestId"] == "new"))
        })
        .await
        .unwrap();
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&new_ack).unwrap(),
        serde_json::json!({"requestId": "new", "textures": [{"id": "eyes", "url": "/eyes.png"}]})
    );
    bob_inbox
        .expect(WAIT, |message| match message {
            Incoming::Sub(Sub::UserJoinedMessage(user))
                if user.user_id == alice_id
                    && user.character_textures.iter().map(|texture| texture.id.as_str()).collect::<Vec<_>>()
                        == ["eyes"] =>
            {
                Some(())
            }
            _ => None,
        })
        .await
        .unwrap();

    gate.add_permits(1);
    tokio::time::sleep(Duration::from_millis(100)).await;
    assert_eq!(calls.load(std::sync::atomic::Ordering::SeqCst), 2);
    assert!(
        bob_inbox
            .expect(Duration::from_millis(100), |message| match message {
                Incoming::Sub(Sub::UserJoinedMessage(user))
                    if user.user_id == alice_id
                        && user.character_textures.iter().any(|texture| texture.id == "body") =>
                {
                    Some(())
                }
                _ => None,
            })
            .await
            .is_err()
    );
    alice.close().await;
    bob.close().await;
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn avatar_catalog_lookup_times_out_and_rejects_without_changing_textures() {
    use pb::client_to_server_message::Message as M;

    let (server, gate, started, calls) = start_with_gated_avatar_admin().await;
    let room = "http://play.test/avatar-timeout";
    let (mut alice, mut alice_inbox) = bot(&server, room, "Alice", 100, 100).await;
    let (bob, mut bob_inbox) = bot(&server, room, "Bob", 200, 100).await;
    let alice_id = alice.user_id;
    let sent_at = tokio::time::Instant::now();
    alice
        .send(M::SetPlayerDetailsMessage(pb::SetPlayerDetailsMessage {
            set_variable: Some(pb::SetPlayerVariableMessage {
                name: "konclui.avatar".into(),
                value: serde_json::json!({"requestId": "slow", "textureIds": ["body"]}).to_string(),
                ..Default::default()
            }),
            ..Default::default()
        }))
        .await
        .unwrap();
    started.notified().await;

    let ack = alice_inbox
        .expect(Duration::from_secs(12), |message| {
            player_details_variable(message, "konclui.avatar.ack").filter(|value| {
                serde_json::from_str::<serde_json::Value>(value).is_ok_and(|v| v["requestId"] == "slow")
            })
        })
        .await
        .unwrap();
    assert_eq!(serde_json::from_str::<serde_json::Value>(&ack).unwrap(), serde_json::json!({"requestId": "slow"}));
    assert!(sent_at.elapsed() >= Duration::from_secs(7));
    assert_eq!(calls.load(std::sync::atomic::Ordering::SeqCst), 1);
    gate.add_permits(1);
    tokio::time::sleep(Duration::from_millis(100)).await;
    assert!(
        bob_inbox
            .expect(Duration::from_millis(100), |message| match message {
                Incoming::Sub(Sub::UserJoinedMessage(user))
                    if user.user_id == alice_id
                        && user.character_textures.iter().any(|texture| texture.id == "body") =>
                {
                    Some(())
                }
                _ => None,
            })
            .await
            .is_err()
    );
    alice.close().await;
    bob.close().await;
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn prejoin_avatar_requests_are_rejected_before_catalog_lookup() {
    use futures_util::{SinkExt, StreamExt};
    use prost::Message as _;
    use tokio_tungstenite::connect_async;
    use tokio_tungstenite::tungstenite::Message as WsMessage;
    use tokio_tungstenite::tungstenite::client::IntoClientRequest;
    use tokio_tungstenite::tungstenite::http::HeaderValue;

    let (server, woka_queries) = start_with_avatar_admin().await;
    let token: serde_json::Value =
        reqwest::Client::new().post(format!("{server}/anonymLogin")).send().await.unwrap().json().await.unwrap();
    let mut query = form_urlencoded::Serializer::new(String::new());
    query
        .append_pair("roomId", "http://play.test/prejoin-avatar")
        .append_pair("characterTextureIds", "male1")
        .append_pair("version", "dev")
        .append_pair("chatID", "")
        .append_pair("roomName", "")
        .append_pair("cameraState", "false")
        .append_pair("microphoneState", "false")
        .append_pair("tabId", "prejoin-tab")
        .append_pair("connectionId", "prejoin-connection");
    let url = format!("{}/ws/room?{}", server.replacen("http", "ws", 1), query.finish());
    let mut request = url.into_client_request().unwrap();
    request
        .headers_mut()
        .insert("Sec-WebSocket-Protocol", HeaderValue::from_str(token["authToken"].as_str().unwrap()).unwrap());
    let (mut socket, _) = connect_async(request).await.unwrap();
    let WsMessage::Binary(bytes) = tokio::time::timeout(WAIT, socket.next()).await.unwrap().unwrap().unwrap() else {
        panic!("the server must send RoomConnected before any join request");
    };
    let connected = pb::PusherToFrontWebSocketMessage::decode(bytes).unwrap();
    assert!(matches!(connected.message.and_then(|message| message.message), Some(Top::RoomConnectedMessage(_))));

    let request = pb::FrontToPusherWebSocketMessage {
        nonce: 1,
        message: Some(pb::ClientToServerMessage {
            message: Some(pb::client_to_server_message::Message::SetPlayerDetailsMessage(
                pb::SetPlayerDetailsMessage {
                    set_variable: Some(pb::SetPlayerVariableMessage {
                        name: "konclui.avatar".into(),
                        value: serde_json::json!({"requestId": "prejoin", "textureIds": ["body"]}).to_string(),
                        ..Default::default()
                    }),
                    ..Default::default()
                },
            )),
        }),
    };
    socket.send(WsMessage::Binary(request.encode_to_vec().into())).await.unwrap();

    let mut ack = None;
    let deadline = tokio::time::Instant::now() + WAIT;
    while ack.is_none() {
        let left = deadline.saturating_duration_since(tokio::time::Instant::now());
        let WsMessage::Binary(bytes) = tokio::time::timeout(left, socket.next()).await.unwrap().unwrap().unwrap()
        else {
            continue;
        };
        let frame = pb::PusherToFrontWebSocketMessage::decode(bytes).unwrap();
        if let Some(Top::BatchMessage(batch)) = frame.message.and_then(|message| message.message) {
            for entry in batch.payload {
                if let Some(message) = entry.message {
                    let incoming = Incoming::Sub(message);
                    ack = player_details_variable(&incoming, "konclui.avatar.ack");
                }
                if ack.is_some() {
                    break;
                }
            }
        }
    }
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&ack.unwrap()).unwrap(),
        serde_json::json!({"requestId": "prejoin"})
    );
    assert!(woka_queries.lock().is_empty(), "prejoin requests must not query the catalog");
    socket.close(None).await.unwrap();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn non_video_spaces_do_not_forward_voice_indicator_changes() {
    use pb::client_to_server_message::Message as M;

    let server = start().await;
    let room = "http://play.test/non-video-voice";
    let (mut alice, mut alice_inbox) = bot(&server, room, "Alice", 100, 100).await;
    let (mut bob, mut bob_inbox) = bot(&server, room, "Bob", 200, 100).await;
    let alice_join = alice.join_space("plain-space", &[]).await.unwrap();
    alice_inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Top(Top::AnswerMessage(answer))
                if answer.id == alice_join
                    && matches!(answer.answer.as_ref(), Some(pb::answer_message::Answer::JoinSpaceAnswer(_))))
            .then_some(())
        })
        .await
        .unwrap();
    alice.watch_space("plain-space").await.unwrap();
    let bob_join = bob.join_space("plain-space", &[]).await.unwrap();
    bob_inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Top(Top::AnswerMessage(answer))
                if answer.id == bob_join
                    && matches!(answer.answer.as_ref(), Some(pb::answer_message::Answer::JoinSpaceAnswer(_))))
            .then_some(())
        })
        .await
        .unwrap();
    bob.watch_space("plain-space").await.unwrap();

    alice
        .send(M::SetPlayerDetailsMessage(pb::SetPlayerDetailsMessage {
            show_voice_indicator: Some(true),
            ..Default::default()
        }))
        .await
        .unwrap();

    let update = bob_inbox
        .expect(Duration::from_millis(150), |message| match message {
            Incoming::Sub(Sub::UpdateSpaceUserMessage(update))
                if update.update_mask.as_ref().is_some_and(|mask| mask.paths == ["showVoiceIndicator"]) =>
            {
                Some(())
            }
            _ => None,
        })
        .await;
    assert!(update.is_err(), "a space without video properties must not receive this update");
    alice.close().await;
    bob.close().await;
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn denied_move_keeps_the_last_forwarded_position_and_applies_its_viewport() {
    let server = start_with(&[("SECRET_KEY", "test")]).await.0;
    let room = "http://play.test/_/global/maps.test/move-limiter.json";
    let (mut alice, mut alice_inbox) = bot(&server, room, "Alice", 100, 100).await;
    let (mut bob, mut bob_inbox) = bot(&server, room, "Bob", 400, 100).await;
    let (far, _) = bot(&server, room, "Far", 2500, 2500).await;
    let bob_id = bob.user_id;
    let alice_id = alice.user_id;
    let far_id = far.user_id;

    alice_inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Sub(Sub::UserJoinedMessage(user)) if user.user_id == bob_id).then_some(())
        })
        .await
        .unwrap();
    bob_inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Sub(Sub::UserJoinedMessage(user)) if user.user_id == alice_id).then_some(())
        })
        .await
        .unwrap();

    for x in 500..600 {
        let viewport = if x == 599 { (2000, 2000, 3000, 3000) } else { SCREEN };
        bob.move_to(x, 100, true, viewport).await.unwrap();
    }
    bob_inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Sub(Sub::UserJoinedMessage(user)) if user.user_id == far_id).then_some(())
        })
        .await
        .unwrap();

    alice
        .send(pb::client_to_server_message::Message::ViewportMessage(pb::ViewportMessage {
            left: 4000,
            top: 4000,
            right: 5000,
            bottom: 5000,
        }))
        .await
        .unwrap();
    alice_inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Sub(Sub::UserLeftMessage(user)) if user.user_id == bob_id).then_some(())
        })
        .await
        .unwrap();

    let forwarded: Vec<i32> = alice_inbox
        .seen()
        .iter()
        .filter_map(|message| match message {
            Incoming::Sub(Sub::UserMovedMessage(user)) if user.user_id == bob_id => {
                user.position.as_ref().map(|position| position.x)
            }
            _ => None,
        })
        .collect();
    assert!(!forwarded.is_empty(), "the room forwarded admitted moves");
    assert!(forwarded.iter().all(|x| *x < 599), "the denied final move was not forwarded: {forwarded:?}");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn configured_batch_interval_delays_submessages_per_socket() {
    let server = start_with(&[
        ("SECRET_KEY", "test"),
        ("PUSHER_BATCH_INTERVAL_MS", "250"),
        ("PUSHER_BATCH_EARLY_FLUSH_MS", "0"),
    ])
    .await
    .0;
    let room = "http://play.test/_/global/maps.test/batch-interval.json";
    let (_, mut alice_inbox) = bot(&server, room, "Alice", 100, 100).await;
    let (mut bob, _) = bot(&server, room, "Bob", 400, 100).await;
    alice_inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Sub(Sub::UserJoinedMessage(user)) if user.user_id == bob.user_id).then_some(())
        })
        .await
        .unwrap();

    let sent_at = tokio::time::Instant::now();
    bob.move_to(300, 100, true, SCREEN).await.unwrap();
    alice_inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Sub(Sub::UserMovedMessage(user)) if user.user_id == bob.user_id).then_some(())
        })
        .await
        .unwrap();
    assert!(
        sent_at.elapsed() >= Duration::from_millis(180),
        "the configured 250 ms batch interval was bypassed: {:?}",
        sent_at.elapsed()
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn viewer_budget_admits_nearest_peers_and_flushes_reduced_moves() {
    let server = start_with(&[
        ("SECRET_KEY", "test"),
        ("PUSHER_VIEWER_BUDGET_ENABLED", "true"),
        ("PUSHER_VIEWER_FULL_RATE_PEERS", "1"),
        ("PUSHER_VIEWER_MAX_PEERS", "2"),
    ])
    .await
    .0;
    let room = "http://play.test/_/global/maps.test/viewer-budget.json";
    let (mut nearest, _nearest_inbox) = bot(&server, room, "Nearest", 500, 500).await;
    let (mut reduced, _reduced_inbox) = bot(&server, room, "Reduced", 700, 500).await;
    let (far, _far_inbox) = bot(&server, room, "Far", 900, 500).await;
    let (_viewer, mut inbox) = bot(&server, room, "Viewer", 1000, 500).await;
    let nearest_id = nearest.user_id;
    let reduced_id = reduced.user_id;
    let far_id = far.user_id;

    inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Sub(Sub::UserJoinedMessage(user)) if user.user_id == nearest_id).then_some(())
        })
        .await
        .unwrap();
    inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Sub(Sub::UserJoinedMessage(user)) if user.user_id == reduced_id).then_some(())
        })
        .await
        .unwrap();
    let joined_ids: HashSet<i32> = inbox
        .seen()
        .iter()
        .filter_map(|message| match message {
            Incoming::Sub(Sub::UserJoinedMessage(user)) => Some(user.user_id),
            _ => None,
        })
        .collect();
    assert_eq!(joined_ids, HashSet::from([nearest_id, reduced_id]));
    assert!(!joined_ids.contains(&far_id), "the third-ranked peer must remain outside the scene budget");

    let sent_at = tokio::time::Instant::now();
    nearest.move_to(510, 500, true, SCREEN).await.unwrap();
    inbox
        .expect(Duration::from_millis(400), |message| {
            matches!(message, Incoming::Sub(Sub::UserMovedMessage(user)) if user.user_id == nearest_id && user.position.as_ref().is_some_and(|position| position.x == 510)).then_some(())
        })
        .await
        .unwrap();
    assert!(sent_at.elapsed() < Duration::from_millis(400), "full-rate moves should not wait for a budget tick");

    reduced.move_to(720, 500, true, SCREEN).await.unwrap();
    inbox
        .expect(Duration::from_secs(3), |message| {
            matches!(message, Incoming::Sub(Sub::UserMovedMessage(user)) if user.user_id == reduced_id && user.position.as_ref().is_some_and(|position| position.x == 720)).then_some(())
        })
        .await
        .unwrap();

    reduced.move_to(730, 500, false, SCREEN).await.unwrap();
    inbox
        .expect(Duration::from_millis(400), |message| {
            matches!(message, Incoming::Sub(Sub::UserMovedMessage(user)) if user.user_id == reduced_id && user.position.as_ref().is_some_and(|position| position.x == 730)).then_some(())
        })
        .await
        .unwrap();
    tokio::time::sleep(Duration::from_millis(1100)).await;
    let stop_updates = inbox
        .seen()
        .iter()
        .filter(|message| {
            matches!(message, Incoming::Sub(Sub::UserMovedMessage(user)) if user.user_id == reduced_id && user.position.as_ref().is_some_and(|position| position.x == 730))
        })
        .count();
    assert_eq!(stop_updates, 1, "the stop must not be replayed by a later reduced-rate flush");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn denied_move_origin_ranks_peers_added_by_its_viewport() {
    let server = start_with(&[
        ("SECRET_KEY", "test"),
        ("PUSHER_VIEWER_BUDGET_ENABLED", "true"),
        ("PUSHER_VIEWER_FULL_RATE_PEERS", "1"),
        ("PUSHER_VIEWER_MAX_PEERS", "1"),
    ])
    .await
    .0;
    let room = "http://play.test/_/global/maps.test/denied-viewer-origin.json";
    let (left, _left_inbox) = bot(&server, room, "Left", 530, 500).await;
    let (right, _right_inbox) = bot(&server, room, "Right", 580, 500).await;
    let (mut viewer, mut inbox) = bot(&server, room, "Viewer", 1000, 800).await;
    let left_id = left.user_id;
    let right_id = right.user_id;

    inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Sub(Sub::UserJoinedMessage(user)) if user.user_id == left_id).then_some(())
        })
        .await
        .unwrap();
    let initially_joined: HashSet<i32> = inbox
        .seen()
        .iter()
        .filter_map(|message| match message {
            Incoming::Sub(Sub::UserJoinedMessage(user)) => Some(user.user_id),
            _ => None,
        })
        .collect();
    assert_eq!(initially_joined, HashSet::from([left_id]));

    let narrow = (2000, 0, 3000, 1000);
    viewer
        .send(pb::client_to_server_message::Message::ViewportMessage(pb::ViewportMessage {
            left: narrow.0,
            top: narrow.1,
            right: narrow.2,
            bottom: narrow.3,
        }))
        .await
        .unwrap();
    inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Sub(Sub::UserLeftMessage(user)) if user.user_id == left_id).then_some(())
        })
        .await
        .unwrap();

    for x in 500..600 {
        let viewport = if x == 599 { SCREEN } else { narrow };
        viewer.move_to(x, 800, true, viewport).await.unwrap();
    }
    inbox
        .expect(WAIT, |message| {
            matches!(message, Incoming::Sub(Sub::UserJoinedMessage(user)) if user.user_id == right_id).then_some(())
        })
        .await
        .unwrap();

    let joined_ids: HashSet<i32> = inbox
        .seen()
        .iter()
        .filter_map(|message| match message {
            Incoming::Sub(Sub::UserJoinedMessage(user)) => Some(user.user_id),
            _ => None,
        })
        .collect();
    assert!(joined_ids.contains(&right_id), "the denied move's origin must rank the right peer first");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn two_players_see_each_other_move_and_form_a_bubble() {
    let server = start().await;
    let room = "http://play.test/_/global/maps.test/e2e.json";
    let (mut alice, mut ia) = bot(&server, room, "Alice", 100, 100).await;
    let (mut bob, mut ib) = bot(&server, room, "Bob", 400, 100).await;
    assert!(alice.user_id > 0 && bob.user_id > 0 && alice.user_id != bob.user_id);

    // They see each other.
    let b = bob.user_id;
    let a = alice.user_id;
    ia.expect(WAIT, |m| {
        matches!(m, Incoming::Sub(Sub::UserJoinedMessage(u)) if u.user_id == b && u.name == "Bob").then_some(())
    })
    .await
    .unwrap();
    ib.expect(WAIT, |m| matches!(m, Incoming::Sub(Sub::UserJoinedMessage(u)) if u.user_id == a).then_some(()))
        .await
        .unwrap();

    // Bob walks to Alice: she sees him move, both are put in the same bubble.
    bob.move_to(250, 100, true, SCREEN).await.unwrap();
    bob.move_to(130, 100, false, SCREEN).await.unwrap();
    ia.expect(WAIT, |m| match m {
        Incoming::Sub(Sub::UserMovedMessage(u)) if u.user_id == b && u.position.as_ref()?.x == 130 => Some(()),
        _ => None,
    })
    .await
    .unwrap();
    let space_a = ia
        .expect(WAIT, |m| match m {
            Incoming::Top(Top::JoinSpaceRequestMessage(r)) => Some(r.space_name.clone()),
            _ => None,
        })
        .await
        .unwrap();
    let space_b = ib
        .expect(WAIT, |m| match m {
            Incoming::Top(Top::JoinSpaceRequestMessage(r)) => Some(r.space_name.clone()),
            _ => None,
        })
        .await
        .unwrap();
    assert_eq!(space_a, space_b);
    assert!(space_a.starts_with(&format!("{room}#")));
    ia.expect(WAIT, |m| match m {
        Incoming::Sub(Sub::GroupUpdateMessage(g)) if g.user_ids.contains(&a) && g.user_ids.contains(&b) => Some(()),
        _ => None,
    })
    .await
    .unwrap();

    // The bubble's space: joining gets the answer, then the peer-to-peer switch; watching starts the call.
    let qa = alice.join_space(&space_a, &MEDIA).await.unwrap();
    ia.expect(WAIT, |m| match m {
        Incoming::Top(Top::AnswerMessage(pb::AnswerMessage {
            id,
            answer: Some(pb::answer_message::Answer::JoinSpaceAnswer(j)),
        })) if *id == qa => Some(j.space_user_id.clone()),
        _ => None,
    })
    .await
    .map(|id| assert_eq!(id, alice.space_user_id()))
    .unwrap();
    ia.expect(WAIT, |m| {
        matches!(private_event(m), Some((_, pb::private_space_event::Event::SwitchMessage(s))) if s.strategy == "WEBRTC")
            .then_some(())
    })
    .await
    .unwrap();
    alice.watch_space(&space_a).await.unwrap();
    bob.join_space(&space_b, &MEDIA).await.unwrap();
    bob.watch_space(&space_b).await.unwrap();
    let init = ib
        .expect(WAIT, |m| match m {
            Incoming::Sub(Sub::InitSpaceUsersMessage(i)) => Some(i.users.len()),
            _ => None,
        })
        .await
        .unwrap();
    assert_eq!(init, 2);
    let (bob_id, alice_id) = (bob.space_user_id(), alice.space_user_id());
    let alice_offers = ia
        .expect(WAIT, |m| match private_event(m) {
            Some((sender, pb::private_space_event::Event::WebRtcStartMessage(s))) if sender.space_user_id == bob_id => {
                Some(s.initiator)
            }
            _ => None,
        })
        .await
        .unwrap();
    let bob_offers = ib
        .expect(WAIT, |m| match private_event(m) {
            Some((sender, pb::private_space_event::Event::WebRtcStartMessage(s)))
                if sender.space_user_id == alice_id =>
            {
                Some(s.initiator)
            }
            _ => None,
        })
        .await
        .unwrap();
    // One end offers, the other answers (which one depends on whose watch came first).
    assert_ne!(alice_offers, bob_offers);

    // Bob leaves: Alice sees him go and the bubble disappear.
    bob.close().await;
    ia.expect(WAIT, |m| matches!(m, Incoming::Sub(Sub::UserLeftMessage(u)) if u.user_id == b).then_some(()))
        .await
        .unwrap();
    ia.expect(WAIT, |m| matches!(m, Incoming::Sub(Sub::GroupDeleteMessage(_))).then_some(())).await.unwrap();
}

/// Many rooms active at the same time: every player of every room sees the final position of the others,
/// and nothing leaks between rooms (each room uses its own x offset, so a stray message would show).
#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn many_rooms_in_parallel() {
    let server = start().await;
    const ROOMS: i32 = 40;
    const PER_ROOM: i32 = 4;
    let mut tasks = Vec::new();
    for r in 0..ROOMS {
        let server = server.clone();
        tasks.push(tokio::spawn(async move {
            let room = format!("http://play.test/_/global/maps.test/room{r}.json");
            let x = |i: i32| 100 + 200 * i + r;
            let mut bots = Vec::new();
            for i in 0..PER_ROOM {
                bots.push(bot(&server, &room, &format!("r{r}u{i}"), x(i), 500).await);
            }
            let ids: Vec<i32> = bots.iter().map(|(b, _)| b.user_id).collect();
            for step in 0..20 {
                for (i, (b, _)) in bots.iter_mut().enumerate() {
                    b.move_to(x(i as i32), 500 + step, step < 19, SCREEN).await.unwrap();
                }
            }
            for (b, inbox) in bots.iter_mut() {
                for &id in ids.iter().filter(|id| **id != b.user_id) {
                    inbox
                        .expect(WAIT, |m| match m {
                            Incoming::Sub(Sub::UserMovedMessage(u))
                                if u.user_id == id && u.position.as_ref()?.y == 519 =>
                            {
                                Some(())
                            }
                            _ => None,
                        })
                        .await
                        .unwrap_or_else(|e| panic!("room {r}: {}", e.0));
                }
                for m in inbox.seen() {
                    let pos = match m {
                        Incoming::Sub(Sub::UserMovedMessage(u)) => u.position.as_ref(),
                        Incoming::Sub(Sub::UserJoinedMessage(u)) => u.position.as_ref(),
                        _ => None,
                    };
                    if let Some(p) = pos {
                        assert_eq!((p.x - 100) % 200, r, "room {r} saw a player of another room");
                    }
                }
            }
        }));
    }
    for t in tasks {
        t.await.unwrap();
    }
}

/// Hundreds of players in one room: each sees everybody arrive, and the last move of a player reaches all.
#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn hundreds_of_players_in_one_room() {
    let server = start().await;
    const N: i32 = 300;
    let room = "http://play.test/_/global/maps.test/big.json";
    let mut bots = Vec::new();
    for i in 0..N {
        // Far enough apart that nobody forms a bubble: this is about the fan-out.
        bots.push(bot(&server, room, &format!("u{i}"), (i % 20) * 50, (i / 20) * 60).await);
    }
    let (mover, _) = &mut bots[0];
    let mover_id = mover.user_id;
    mover.move_to(999, 999, false, SCREEN).await.unwrap();
    let mut handles = Vec::new();
    for (b, mut inbox) in bots.into_iter().skip(1) {
        handles.push(tokio::spawn(async move {
            let mut seen = HashSet::new();
            inbox
                .expect(Duration::from_secs(20), |m| {
                    if let Incoming::Sub(Sub::UserJoinedMessage(u)) = m {
                        seen.insert(u.user_id);
                    }
                    (seen.len() as i32 >= N - 1).then_some(())
                })
                .await
                .unwrap();
            inbox
                .expect(Duration::from_secs(20), |m| match m {
                    Incoming::Sub(Sub::UserMovedMessage(u))
                        if u.user_id == mover_id && u.position.as_ref()?.x == 999 =>
                    {
                        Some(())
                    }
                    _ => None,
                })
                .await
                .unwrap();
            b
        }));
    }
    for h in handles {
        h.await.unwrap();
    }
}

fn answer_to(id: i32) -> impl FnMut(&Incoming) -> Option<pb::answer_message::Answer> {
    move |m| match m {
        Incoming::Top(Top::AnswerMessage(a)) if a.id == id => a.answer.clone(),
        _ => None,
    }
}

fn state_patch(m: &Incoming) -> Option<serde_json::Value> {
    match m {
        Incoming::Sub(Sub::SpaceStatePatchMessage(p)) => serde_json::from_str(&p.patch).ok(),
        _ => None,
    }
}

fn state_query(space: &str, q: pb::space_state_query::Query) -> pb::query_message::Query {
    pb::query_message::Query::SpaceStateQuery(pb::SpaceStateQueryFrontToPusher {
        space_name: space.into(),
        query: Some(pb::SpaceStateQuery { query: Some(q) }),
    })
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_state_change_reaches_every_member_before_the_answer() {
    use pb::answer_message::Answer;
    use pb::space_state_query::Query as Q;
    let server = start().await;
    let room = "http://play.test/_/global/maps.test/state.json";
    let (mut alice, mut ia) = bot(&server, room, "Alice", 100, 100).await;
    let (mut bob, mut ib) = bot(&server, room, "Bob", 3000, 3000).await;
    for (b, inbox) in [(&mut alice, &mut ia), (&mut bob, &mut ib)] {
        let q = b.join_space("hall", &[]).await.unwrap();
        inbox.expect(WAIT, answer_to(q)).await.unwrap();
        // Then the whole state, as one root replace.
        let init = inbox.expect(WAIT, state_patch).await.unwrap();
        assert_eq!(init[0]["path"], "");
        assert_eq!(init[0]["value"]["recording"]["status"], "idle");
    }
    ia.clear();

    let q = alice.query(state_query("hall", Q::RaiseHand(pb::RaiseHandQuery { raised: true }))).await.unwrap();
    assert!(matches!(ia.expect(WAIT, answer_to(q)).await.unwrap(), Answer::SpaceStateAnswer(_)));
    let patch = ia.seen().iter().find_map(state_patch).expect("the patch came before the answer");
    assert_eq!(patch[0]["op"], "add");
    assert_eq!(patch[0]["path"], "/raisedHands/0");
    assert_eq!(patch[0]["value"]["spaceUserId"], alice.space_user_id());
    let seen_by_bob = ib.expect(WAIT, |m| state_patch(m).filter(|p| p[0]["path"] == "/raisedHands/0")).await.unwrap();
    assert_eq!(seen_by_bob, patch);

    // A refused query: an error, and nothing changes.
    ib.clear();
    let vote = Q::VotePoll(pb::VotePollQuery { poll_id: "nope".into(), answer_ids: vec![] });
    let q = bob.query(state_query("hall", vote)).await.unwrap();
    match ib.expect(WAIT, answer_to(q)).await.unwrap() {
        Answer::Error(e) => assert!(e.message.contains("Poll nope does not exist in this space"), "{}", e.message),
        other => panic!("{other:?}"),
    }
    assert!(ib.seen().iter().all(|m| state_patch(m).is_none()));
}

fn edit(id: &str, message: pb::edit_map_message::Message) -> pb::client_to_server_message::Message {
    pb::client_to_server_message::Message::EditMapCommandMessage(pb::EditMapCommandMessage {
        id: id.into(),
        edit_map_message: Some(pb::EditMapMessage { message: Some(message) }),
    })
}

fn edit_echo(m: &Incoming) -> Option<&pb::EditMapCommandMessage> {
    match m {
        Incoming::Sub(Sub::EditMapCommandMessage(c)) => Some(c),
        _ => None,
    }
}

fn zip_of(files: &[(&str, &str)]) -> Vec<u8> {
    use std::io::Write;
    let mut zip = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
    for (name, content) in files {
        zip.start_file(*name, zip::write::SimpleFileOptions::default()).unwrap();
        zip.write_all(content.as_bytes()).unwrap();
    }
    zip.finish().unwrap().into_inner()
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn map_edits_reach_the_room_and_the_file_and_an_upload_resets_them() {
    use pb::edit_map_message::Message as E;
    let dir = std::env::temp_dir().join(format!("wa-rust-maps-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    let wam = r#"{"version":"1.0.0","mapUrl":"./t.tmj","areas":[],"entities":{},"entityCollections":[]}"#;
    std::fs::write(dir.join("maps/t.wam"), wam).unwrap();
    std::fs::write(dir.join("maps/old.png"), "x").unwrap();
    let (server, maps) = start_with(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_MAP_EDITOR", "true"),
        ("ENABLE_BASIC_AUTHENTICATION", "true"),
        ("AUTHENTICATION_USER", "john"),
        ("AUTHENTICATION_PASSWORD", "pw"),
    ])
    .await;
    let room = "http://play.test/~/maps/t.wam";
    let (mut alice, mut ia) = bot(&server, room, "Alice", 100, 100).await;
    let (_bob, mut ib) = bot(&server, room, "Bob", 3000, 3000).await;

    // A created area comes back to everyone, the sender included, under its id.
    let area = pb::CreateAreaMessage {
        id: "area-1".into(),
        x: 32,
        y: 64,
        width: 96,
        height: 64,
        name: String::new(),
        properties: vec![],
        modify_server_data: None,
    };
    alice.send(edit("cmd-1", E::CreateAreaMessage(area.clone()))).await.unwrap();
    for inbox in [&mut ia, &mut ib] {
        inbox.expect(WAIT, |m| edit_echo(m).filter(|c| c.id == "cmd-1").map(|_| ())).await.unwrap();
    }
    // A refused command (the area exists): an error, to the sender only.
    alice.send(edit("cmd-2", E::CreateAreaMessage(area))).await.unwrap();
    let error = ia
        .expect(WAIT, |m| {
            edit_echo(m).filter(|c| c.id == "cmd-2").and_then(|c| {
                match c.edit_map_message.as_ref()?.message.as_ref()? {
                    E::ErrorCommandMessage(e) => Some(e.reason.clone()),
                    _ => None,
                }
            })
        })
        .await
        .unwrap();
    assert!(error.contains("Could not execute CreateArea"), "{error}");
    assert!(ib.seen().iter().all(|m| edit_echo(m).is_none_or(|c| c.id != "cmd-2")));

    // The file is saved, migrated, with the area; served with CORS, a missing one is a 404.
    let http = reqwest::Client::new();
    let mut saved = serde_json::Value::Null;
    for _ in 0..50 {
        let r = http.get(format!("{maps}/maps/t.wam")).send().await.unwrap();
        assert_eq!(r.headers()["access-control-allow-origin"], "*");
        saved = r.json().await.unwrap();
        if saved["lastCommandId"] == "cmd-1" {
            break;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    assert_eq!(saved["version"], "2.1.0");
    assert_eq!(saved["areas"][0]["id"], "area-1");
    assert_eq!(saved["areas"][0]["visible"], true);
    let missing = http.get(format!("{maps}/maps/nope.wam")).send().await.unwrap();
    assert_eq!(missing.status(), 404);

    // Upload: refused without credentials; with them, the directory is replaced and the room told to reload.
    let zip = zip_of(&[
        ("maps/t.tmj", r#"{"properties":[{"name":"mapName","type":"string","value":"T"}]}"#),
        ("maps/u.wam", wam),
    ]);
    let mut body = b"--XyZ\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.zip\"\r\n\r\n".to_vec();
    body.extend_from_slice(&zip);
    body.extend_from_slice(b"\r\n--XyZ--\r\n");
    let post = |auth: bool| {
        let request = http
            .post(format!("{maps}/upload"))
            .header("content-type", "multipart/form-data; boundary=XyZ")
            .body(body.clone());
        if auth { request.basic_auth("john", Some("pw")) } else { request }
    };
    assert_eq!(post(false).send().await.unwrap().status(), 401);
    let uploaded = post(true).send().await.unwrap();
    assert_eq!(uploaded.status(), 200, "{:?}", uploaded.text().await);
    ia.expect(WAIT, |m| matches!(m, Incoming::Top(Top::RefreshRoomMessage(_))).then_some(())).await.unwrap();
    assert!(!dir.join("maps/old.png").exists());
    assert!(dir.join("maps/u.wam").exists());
    // t.wam came without its map's new WAM: its edits survive the reset.
    let kept: serde_json::Value = serde_json::from_slice(&std::fs::read(dir.join("maps/t.wam")).unwrap()).unwrap();
    assert_eq!(kept["areas"][0]["id"], "area-1");
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn the_room_goes_on_during_a_slow_upload_and_the_edits_keep_their_order() {
    use pb::edit_map_message::Message as E;
    let dir = std::env::temp_dir().join(format!("wa-rust-slow-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    let wam = r#"{"version":"1.0.0","mapUrl":"./t.tmj","areas":[],"entities":{},"entityCollections":[]}"#;
    std::fs::write(dir.join("maps/t.wam"), wam).unwrap();
    let (server, _maps, state) = start_state(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_MAP_EDITOR", "true"),
    ])
    .await;
    let room = "http://play.test/~/maps/t.wam";
    let (mut alice, _ia) = bot(&server, room, "Alice", 100, 100).await;
    let (_bob, mut ib) = bot(&server, room, "Bob", 200, 200).await;
    let a = alice.user_id;

    // The disk hangs: the custom entity cannot be written.
    let disk = state.storage.hold_writes().await;
    let upload = pb::UploadEntityMessage {
        file: vec![1, 2, 3].into(),
        id: "entity-1".into(),
        name: "Lamp".into(),
        image_path: "lamp.png".into(),
        ..Default::default()
    };
    alice.send(edit("cmd-upload", E::UploadEntityMessage(upload))).await.unwrap();
    let area = pb::CreateAreaMessage { id: "area-1".into(), x: 0, y: 0, width: 32, height: 32, ..Default::default() };
    alice.send(edit("cmd-area", E::CreateAreaMessage(area))).await.unwrap();
    // Meanwhile the room still delivers moves.
    alice.move_to(130, 100, true, SCREEN).await.unwrap();
    ib.expect(WAIT, |m| match m {
        Incoming::Sub(Sub::UserMovedMessage(u)) if u.user_id == a && u.position.as_ref()?.x == 130 => Some(()),
        _ => None,
    })
    .await
    .unwrap();
    assert!(ib.seen().iter().all(|m| edit_echo(m).is_none()), "no edit may pass the one waiting for the disk");

    // The disk comes back: the upload, then the area, in that order, owner set by the server.
    drop(disk);
    let ids = ib
        .expect(WAIT, {
            let mut ids = Vec::new();
            move |m| {
                ids.extend(edit_echo(m).map(|c| c.id.clone()));
                (ids.len() == 2).then(|| ids.clone())
            }
        })
        .await
        .unwrap();
    assert_eq!(ids, ["cmd-upload", "cmd-area"]);
    let owner = ib.seen().iter().find_map(|m| match edit_echo(m)?.edit_map_message.as_ref()?.message.as_ref()? {
        E::UploadEntityMessage(u) => u.owner_id.clone(),
        _ => None,
    });
    assert!(owner.is_some_and(|o| !o.is_empty()));
    assert!(dir.join("assets/entities/lamp.png").exists());
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn replacing_a_same_tab_connection_does_not_leak_area_occupancy() {
    let dir = std::env::temp_dir().join(format!("wa-rust-same-tab-area-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    std::fs::write(
        dir.join("maps/t.wam"),
        r#"{"version":"2.1.0","mapUrl":"./t.tmj","areas":[{"id":"area","x":0,"y":0,"width":100,"height":100,"name":"","properties":[{"id":"capacity","type":"maxUsersInAreaPropertyData","maxUsers":1}]}],"entities":{},"entityCollections":[]}"#,
    )
    .unwrap();
    let server = start_with(&[("SECRET_KEY", "test"), ("STORAGE_DIRECTORY", dir.to_str().unwrap())]).await.0;
    let room = "http://play.test/~/maps/t.wam";
    let (observer, mut inbox) = bot(&server, room, "Observer", 500, 500).await;
    let token =
        wa_server::jwt::create("test", wa_server::jwt::Claims { identifier: "same-user".into(), ..Default::default() });
    let (old, _) = bot_with_ids(&server, room, "Old", 50, 50, token.clone(), "same-tab", "old-connection").await;
    let (new, _) = bot_with_ids(&server, room, "New", 50, 50, token, "same-tab", "new-connection").await;
    new.close().await;

    inbox
        .expect(WAIT, |message| match message {
            Incoming::Sub(Sub::AreaPropertyVariableMessage(variable))
                if variable.area_id == "area"
                    && variable.property_id == "capacity"
                    && variable.key == "maxUsersReached"
                    && variable.value == "false" =>
            {
                Some(())
            }
            _ => None,
        })
        .await
        .unwrap();

    old.close().await;
    observer.close().await;
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn post_to_a_private_file_requires_authentication() {
    let dir = std::env::temp_dir().join(format!("wa-rust-private-post-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("private/files")).unwrap();
    std::fs::write(dir.join("private/files/secret.pdf"), b"private document").unwrap();
    let (_server, maps) = start_with(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_BEARER_AUTHENTICATION", "true"),
        ("AUTHENTICATION_TOKEN", "expected-token"),
    ])
    .await;

    let response = reqwest::Client::new().post(format!("{maps}/private/files/secret.pdf")).send().await.unwrap();
    assert_eq!(response.status(), 401);

    let encoded = reqwest::Client::new().post(format!("{maps}/%70rivate/files/secret.pdf")).send().await.unwrap();
    assert_eq!(encoded.status(), 401);

    let allowed = reqwest::Client::new()
        .post(format!("{maps}/private/files/secret.pdf"))
        .bearer_auth("expected-token")
        .send()
        .await
        .unwrap();
    assert_eq!(allowed.status(), 405);

    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn an_upload_without_editor_access_is_refused_to_its_sender_only_and_writes_nothing() {
    use pb::edit_map_message::Message as E;
    let dir = std::env::temp_dir().join(format!("wa-rust-upload-rights-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    let wam = r#"{"version":"1.0.0","mapUrl":"./t.tmj","areas":[],"entities":{},"entityCollections":[]}"#;
    std::fs::write(dir.join("maps/t.wam"), wam).unwrap();
    let (server, _maps) = start_with(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_MAP_EDITOR", "true"),
        ("MAP_EDITOR_ALLOW_ALL_USERS", "false"),
    ])
    .await;
    let room = "http://play.test/~/maps/t.wam";
    let (mut vera, mut iv) = bot(&server, room, "Vera", 100, 100).await;
    let (_bob, mut ib) = bot(&server, room, "Bob", 200, 200).await;
    let refusal = |id: &'static str| {
        move |m: &Incoming| {
            edit_echo(m).filter(|c| c.id == id).and_then(|c| match c.edit_map_message.as_ref()?.message.as_ref()? {
                E::ErrorCommandMessage(e) => Some(e.reason.clone()),
                _ => None,
            })
        }
    };

    let entity = pb::UploadEntityMessage {
        file: vec![1, 2, 3].into(),
        id: "entity-1".into(),
        name: "Lamp".into(),
        image_path: "lamp.png".into(),
        ..Default::default()
    };
    vera.send(edit("cmd-entity", E::UploadEntityMessage(entity))).await.unwrap();
    let file = pb::UploadFileMessage {
        id: "file-1".into(),
        name: "doc.pdf".into(),
        property_id: "p".into(),
        file: vec![1].into(),
        ..Default::default()
    };
    vera.send(edit("cmd-file", E::UploadFileMessage(file))).await.unwrap();
    for id in ["cmd-entity", "cmd-file"] {
        let reason = iv.expect(WAIT, refusal(id)).await.unwrap();
        assert!(reason.contains("not allowed to upload"), "{reason}");
    }
    // The delete of an entity already gone still goes to everyone; the uploads before it reached nobody but her.
    vera.send(edit("cmd-delete", E::DeleteEntityMessage(pb::DeleteEntityMessage { id: "none".into() }))).await.unwrap();
    ib.expect(WAIT, |m| edit_echo(m).filter(|c| c.id == "cmd-delete").map(|_| ())).await.unwrap();
    assert!(ib.seen().iter().all(|m| edit_echo(m).is_none_or(|c| c.id == "cmd-delete")));
    assert!(!dir.join("assets/entities/lamp.png").exists());
    assert!(!dir.join("private/files/doc-p.pdf").exists());
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn an_unauthorized_area_edit_does_not_call_its_resource_url() {
    use pb::edit_map_message::Message as E;

    let calls = std::sync::Arc::new(parking_lot::Mutex::new(Vec::new()));
    let seen = calls.clone();
    let app = axum::Router::new().fallback(
        move |axum::extract::OriginalUri(uri): axum::extract::OriginalUri, request: axum::extract::Request| {
            let seen = seen.clone();
            async move {
                seen.lock().push(format!("{} {}", request.method(), uri.path()));
                axum::Json(serde_json::json!({}))
            }
        },
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let resource_base = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move {
        axum::serve(listener, app).await.unwrap();
    });

    let dir = std::env::temp_dir().join(format!("wa-rust-area-rights-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    std::fs::create_dir_all(dir.join("private/files")).unwrap();
    std::fs::write(dir.join("private/files/doc-original.pdf"), b"original").unwrap();
    std::fs::write(
        dir.join("maps/t.wam"),
        r#"{"version":"2.1.0","mapUrl":"./t.tmj","areas":[],"entities":{},"entityCollections":[]}"#,
    )
    .unwrap();
    let (server, _) = start_with(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_MAP_EDITOR", "true"),
        ("MAP_EDITOR_ALLOW_ALL_USERS", "false"),
        ("WHITELISTED_RESOURCE_URLS", &resource_base),
    ])
    .await;
    let (mut alice, mut inbox) = bot(&server, "http://play.test/~/maps/t.wam", "Alice", 100, 100).await;
    let property = serde_json::json!({
        "id": "room",
        "type": "matrixRoomPropertyData",
        "shouldOpenAutomatically": true,
        "displayName": "Private room",
        "resourceUrl": format!("{resource_base}/roomArea"),
        "serverData": {}
    });
    let copied_file = serde_json::json!({
        "id": "copy",
        "type": "openFile",
        "name": "doc.pdf",
        "link": "http://maps.test/private/files/doc-original.pdf",
        "newTab": true
    });
    let area = pb::CreateAreaMessage {
        id: "unauthorized-area".into(),
        properties: vec![wa_server::wire::json_to(&property), wa_server::wire::json_to(&copied_file)],
        ..Default::default()
    };

    alice.send(edit("cmd-denied-area", E::CreateAreaMessage(area))).await.unwrap();
    let reason = inbox
        .expect(WAIT, |message| {
            edit_echo(message).filter(|command| command.id == "cmd-denied-area").and_then(|command| {
                match command.edit_map_message.as_ref()?.message.as_ref()? {
                    E::ErrorCommandMessage(error) => Some(error.reason.clone()),
                    _ => None,
                }
            })
        })
        .await
        .unwrap();
    assert!(reason.contains("not allowed to edit the map"), "{reason}");
    assert!(calls.lock().is_empty(), "external resource calls: {:?}", *calls.lock());
    assert!(!dir.join("private/files/doc-copy.pdf").exists());

    alice.close().await;
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn an_update_to_a_missing_area_is_not_replayed_or_call_its_resource_url() {
    use futures_util::StreamExt;
    use pb::edit_map_message::Message as E;
    use prost::Message as _;
    use tokio_tungstenite::connect_async;
    use tokio_tungstenite::tungstenite::Message as WsMessage;
    use tokio_tungstenite::tungstenite::client::IntoClientRequest;
    use tokio_tungstenite::tungstenite::http::HeaderValue;

    let (resource_server, calls) = fake_synapse().await;
    let dir = std::env::temp_dir().join(format!("wa-rust-missing-area-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    std::fs::write(
        dir.join("maps/t.wam"),
        r#"{"version":"2.1.0","mapUrl":"./t.tmj","areas":[],"entities":{},"entityCollections":[]}"#,
    )
    .unwrap();
    let (server, _) = start_with(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_MAP_EDITOR", "true"),
        ("MAP_EDITOR_ALLOW_ALL_USERS", "false"),
        ("WHITELISTED_RESOURCE_URLS", &resource_server),
    ])
    .await;
    let room = "http://play.test/~/maps/t.wam";
    let (mut alice, mut inbox) = bot(&server, room, "Alice", 100, 100).await;
    let property = serde_json::json!({
        "id": "room",
        "type": "matrixRoomPropertyData",
        "shouldOpenAutomatically": true,
        "displayName": "Orphan room",
        "resourceUrl": format!("{resource_server}/roomArea"),
        "serverData": {}
    });
    let update = pb::ModifyAreaMessage {
        id: "missing-area".into(),
        properties: vec![wa_server::wire::json_to(&property)],
        modify_properties: Some(true),
        ..Default::default()
    };

    alice.send(edit("cmd-missing-area", E::ModifyAreaMessage(update))).await.unwrap();
    let refusal = inbox
        .expect(WAIT, |message| {
            edit_echo(message).filter(|command| command.id == "cmd-missing-area").and_then(|command| {
                match command.edit_map_message.as_ref()?.message.as_ref()? {
                    E::ErrorCommandMessage(error) => Some(error.reason.clone()),
                    _ => None,
                }
            })
        })
        .await
        .unwrap();
    assert_eq!(refusal, "WAM edit completed without a revision claim");
    assert!(calls.lock().is_empty(), "external resource calls: {:?}", *calls.lock());

    let token: serde_json::Value =
        reqwest::Client::new().post(format!("{server}/anonymLogin")).send().await.unwrap().json().await.unwrap();
    let mut query = form_urlencoded::Serializer::new(String::new());
    query
        .append_pair("roomId", room)
        .append_pair("characterTextureIds", "male1")
        .append_pair("version", "dev")
        .append_pair("chatID", "")
        .append_pair("roomName", "")
        .append_pair("cameraState", "false")
        .append_pair("microphoneState", "false")
        .append_pair("tabId", "missing-area-replay-tab")
        .append_pair("connectionId", "missing-area-replay-connection");
    let url = format!("{}/ws/room?{}", server.replacen("http", "ws", 1), query.finish());
    let mut request = url.into_client_request().unwrap();
    request
        .headers_mut()
        .insert("Sec-WebSocket-Protocol", HeaderValue::from_str(token["authToken"].as_str().unwrap()).unwrap());
    let (mut socket, _) = connect_async(request).await.unwrap();
    let WsMessage::Binary(bytes) = tokio::time::timeout(WAIT, socket.next()).await.unwrap().unwrap().unwrap() else {
        panic!("the server must send RoomConnected before any join request");
    };
    let connected = pb::PusherToFrontWebSocketMessage::decode(bytes).unwrap();
    let replayed = match connected.message.and_then(|message| message.message) {
        Some(Top::RoomConnectedMessage(connected)) => {
            connected.edit_map_commands_array_message.map_or_else(Vec::new, |commands| commands.edit_map_commands)
        }
        other => panic!("expected RoomConnected, got {other:?}"),
    };
    assert!(
        replayed.iter().all(|command| command.id != "cmd-missing-area"),
        "a refused missing-area edit must not appear in replay history"
    );

    alice.close().await;
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn moving_a_wam_ends_source_rooms_and_refreshes_destination_rooms() {
    let dir = std::env::temp_dir().join(format!("wa-rust-move-wam-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    std::fs::write(
        dir.join("maps/source.wam"),
        r#"{"version":"2.1.0","mapUrl":"./source.tmj","areas":[],"entities":{},"entityCollections":[]}"#,
    )
    .unwrap();
    std::fs::write(dir.join("maps/source.tmj"), r#"{"properties":[]}"#).unwrap();
    let (server, maps) = start_with(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_BEARER_AUTHENTICATION", "true"),
        ("AUTHENTICATION_TOKEN", "t"),
    ])
    .await;
    let (_source, mut source_inbox) = bot(&server, "http://play.test/~/maps/source.wam", "Source", 100, 100).await;
    let (_destination, mut destination_inbox) =
        bot(&server, "http://play.test/~/maps/destination.wam", "Destination", 100, 100).await;
    destination_inbox
        .expect(WAIT, |message| matches!(message, Incoming::Sub(Sub::ErrorMessage(_))).then_some(()))
        .await
        .unwrap();

    let moved = reqwest::Client::new()
        .post(format!("{maps}/move"))
        .bearer_auth("t")
        .json(&serde_json::json!({"source": "maps/source.wam", "destination": "maps/destination.wam"}))
        .send()
        .await
        .unwrap();
    assert_eq!(moved.status(), 200);
    source_inbox
        .expect(WAIT, |message| matches!(message, Incoming::Top(Top::DeleteMapMessage(_))).then_some(()))
        .await
        .unwrap();
    destination_inbox
        .expect(WAIT, |message| matches!(message, Incoming::Top(Top::RefreshRoomMessage(_))).then_some(()))
        .await
        .unwrap();

    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn copying_a_wam_refreshes_an_active_destination_room() {
    use pb::edit_map_message::Message as E;
    let dir = std::env::temp_dir().join(format!("wa-rust-copy-wam-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    std::fs::write(
        dir.join("maps/source.wam"),
        r#"{"version":"2.1.0","mapUrl":"./source.tmj","areas":[],"entities":{},"entityCollections":[]}"#,
    )
    .unwrap();
    std::fs::write(dir.join("maps/source.tmj"), r#"{"properties":[]}"#).unwrap();
    let (server, maps) = start_with(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_MAP_EDITOR", "true"),
        ("ENABLE_BEARER_AUTHENTICATION", "true"),
        ("AUTHENTICATION_TOKEN", "t"),
    ])
    .await;
    let (mut source, mut source_inbox) = bot(&server, "http://play.test/~/maps/source.wam", "Source", 100, 100).await;
    let (destination, mut destination_inbox) =
        bot(&server, "http://play.test/~/maps/destination.wam", "Destination", 100, 100).await;
    destination_inbox
        .expect(WAIT, |message| matches!(message, Incoming::Sub(Sub::ErrorMessage(_))).then_some(()))
        .await
        .unwrap();

    let copied = reqwest::Client::new()
        .post(format!("{maps}/copy"))
        .bearer_auth("t")
        .json(&serde_json::json!({"source": "maps/source.wam", "destination": "maps/destination.wam"}))
        .send()
        .await
        .unwrap();
    assert_eq!(copied.status(), 201);
    destination_inbox
        .expect(WAIT, |message| matches!(message, Incoming::Top(Top::RefreshRoomMessage(_))).then_some(()))
        .await
        .unwrap();

    let area = pb::CreateAreaMessage { id: "source-area".into(), width: 32, height: 32, ..Default::default() };
    source.send(edit("cmd-source-after-copy", E::CreateAreaMessage(area))).await.unwrap();
    source_inbox
        .expect(WAIT, |message| edit_echo(message).filter(|command| command.id == "cmd-source-after-copy").map(|_| ()))
        .await
        .unwrap();
    let source_path = dir.join("maps/source.wam");
    tokio::time::timeout(WAIT, async {
        loop {
            let wam: serde_json::Value = serde_json::from_slice(&std::fs::read(&source_path).unwrap()).unwrap();
            if wam["areas"].as_array().is_some_and(|areas| areas.iter().any(|area| area["id"] == "source-area")) {
                break;
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    })
    .await
    .unwrap();

    source.close().await;
    destination.close().await;
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn same_url_reopen_uses_cached_wam_while_its_save_is_pending() {
    use pb::edit_map_message::Message as E;
    let dir = std::env::temp_dir().join(format!("wa-rust-wam-cache-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    std::fs::write(
        dir.join("maps/t.wam"),
        r#"{"version":"2.1.0","mapUrl":"./t.tmj","areas":[],"entities":{},"entityCollections":[]}"#,
    )
    .unwrap();
    let room = "http://play.test/~/maps/t.wam";
    let (server, _, state) = start_state(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_MAP_EDITOR", "true"),
    ])
    .await;
    let (mut alice, mut inbox) = bot(&server, room, "Alice", 100, 100).await;
    let held = state.storage.hold_writes().await;

    let area = pb::CreateAreaMessage { id: "area-cache".into(), width: 32, height: 32, ..Default::default() };
    alice.send(edit("cmd-cache", E::CreateAreaMessage(area))).await.unwrap();
    inbox
        .expect(WAIT, |message| edit_echo(message).filter(|command| command.id == "cmd-cache").map(|_| ()))
        .await
        .unwrap();
    alice.close().await;
    tokio::time::timeout(WAIT, async {
        while state.rooms.get(room).is_some() {
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await
    .unwrap();

    let (reopened, _) = tokio::time::timeout(Duration::from_millis(500), bot(&server, room, "Alice again", 100, 100))
        .await
        .expect("same-URL reopen should use the in-memory map while disk save is held");
    drop(held);
    reopened.close().await;
    let wam_path = dir.join("maps/t.wam");
    tokio::time::timeout(WAIT, async {
        loop {
            let wam: serde_json::Value = serde_json::from_slice(&std::fs::read(&wam_path).unwrap()).unwrap();
            if wam["areas"].as_array().is_some_and(|areas| areas.iter().any(|area| area["id"] == "area-cache")) {
                break;
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    })
    .await
    .unwrap();
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn stale_local_url_edits_are_refused_and_reloaded_from_the_shared_file() {
    use pb::edit_map_message::Message as E;
    let dir = std::env::temp_dir().join(format!("wa-rust-stale-wam-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    std::fs::write(
        dir.join("maps/t.wam"),
        r#"{"version":"2.1.0","mapUrl":"./t.tmj","areas":[],"entities":{},"entityCollections":[]}"#,
    )
    .unwrap();
    let server = start_with(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_MAP_EDITOR", "true"),
    ])
    .await
    .0;
    let (mut alice, mut ia) = bot(&server, "http://play.test/~/maps/t.wam", "Alice", 100, 100).await;
    let (mut bob, mut ib) = bot(&server, "http://play.test/~/maps/t.wam?tenant=one", "Bob", 100, 100).await;
    let area =
        |id: &str| pb::CreateAreaMessage { id: id.into(), x: 32, y: 64, width: 96, height: 64, ..Default::default() };

    alice.send(edit("cmd-base-area", E::CreateAreaMessage(area("area-base")))).await.unwrap();
    ia.expect(WAIT, |message| edit_echo(message).filter(|command| command.id == "cmd-base-area").map(|_| ()))
        .await
        .unwrap();
    bob.send(edit("cmd-stale-area", E::CreateAreaMessage(area("area-stale")))).await.unwrap();
    let refusal = ib
        .expect(WAIT, |message| {
            edit_echo(message).filter(|command| command.id == "cmd-stale-area").and_then(|command| {
                match command.edit_map_message.as_ref()?.message.as_ref()? {
                    E::ErrorCommandMessage(error) => Some(error.reason.clone()),
                    _ => None,
                }
            })
        })
        .await
        .unwrap();
    assert_eq!(refusal, "The map changed while you were editing it. Try again.");

    let wam_path = dir.join("maps/t.wam");
    tokio::time::timeout(WAIT, async {
        loop {
            let wam: serde_json::Value = serde_json::from_slice(&std::fs::read(&wam_path).unwrap()).unwrap();
            if wam["areas"].as_array().is_some_and(|areas| areas.iter().any(|area| area["id"] == "area-base")) {
                break;
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    })
    .await
    .unwrap();

    bob.send(edit("cmd-same-room-retry", E::CreateAreaMessage(area("area-same-room-retry")))).await.unwrap();
    let retry_result = ib
        .expect(WAIT, |message| {
            edit_echo(message).filter(|command| command.id == "cmd-same-room-retry").and_then(|command| {
                command.edit_map_message.as_ref()?.message.as_ref().map(|message| match message {
                    E::ErrorCommandMessage(error) => Err(error.reason.clone()),
                    _ => Ok(()),
                })
            })
        })
        .await
        .unwrap();
    assert_eq!(retry_result, Ok(()), "a stale room should accept an edit after reloading the shared WAM");

    tokio::time::timeout(WAIT, async {
        loop {
            let wam: serde_json::Value = serde_json::from_slice(&std::fs::read(&wam_path).unwrap()).unwrap();
            let areas = wam["areas"].as_array().unwrap();
            if areas.iter().any(|area| area["id"] == "area-base")
                && areas.iter().any(|area| area["id"] == "area-same-room-retry")
            {
                assert_eq!(areas.len(), 2);
                break;
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    })
    .await
    .unwrap();
    assert_eq!(std::fs::read_dir(dir.join("maps")).unwrap().count(), 1);

    alice.close().await;
    bob.close().await;
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn distinct_local_url_hosts_and_queries_get_distinct_wam_locks() {
    let dir = std::env::temp_dir().join(format!("wa-rust-local-wam-lock-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    std::fs::write(
        dir.join("maps/t.wam"),
        r#"{"version":"2.1.0","mapUrl":"./t.tmj","areas":[],"entities":{},"entityCollections":[]}"#,
    )
    .unwrap();
    let server = start_with(&[("SECRET_KEY", "test"), ("STORAGE_DIRECTORY", dir.to_str().unwrap())]).await.0;

    let (base, _) = bot(&server, "http://play.test/~/maps/t.wam", "Base", 100, 100).await;
    let (queried, _) = tokio::time::timeout(
        Duration::from_secs(2),
        bot(&server, "http://play.test/~/maps/t.wam?tenant=one", "Query", 100, 100),
    )
    .await
    .expect("a distinct query must not wait for the base URL's WAM lock");
    let (hosted, _) =
        tokio::time::timeout(Duration::from_secs(2), bot(&server, "http://other.test/~/maps/t.wam", "Host", 100, 100))
            .await
            .expect("a distinct host must not wait for the base URL's WAM lock");

    base.close().await;
    queried.close().await;
    hosted.close().await;
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn the_editor_files_of_a_world_stay_in_its_folder() {
    // 8bc544ce0f, and USE_DOMAIN_NAME_IN_PATH: map-storage serves a world's files from the folder of its host, so
    // the editor writes and deletes them there, never at the root shared by every world.
    use pb::edit_map_message::Message as E;
    let dir = std::env::temp_dir().join(format!("wa-rust-world-files-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let world = dir.join("acme.maps.test");
    std::fs::create_dir_all(world.join("maps")).unwrap();
    let wam = r#"{"version":"2.1.0","mapUrl":"./t.tmj","areas":[],"entities":{},"entityCollections":[]}"#;
    std::fs::write(world.join("maps/t.wam"), wam).unwrap();
    let (server, _maps) = start_with(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("USE_DOMAIN_NAME_IN_PATH", "true"),
        ("PUBLIC_MAP_STORAGE_URL", "http://acme.maps.test"),
        ("ENABLE_MAP_EDITOR", "true"),
    ])
    .await;
    let (mut alice, mut ia) = bot(&server, "http://play.test/~/maps/t.wam", "Alice", 100, 100).await;
    let mut send = async |id: &'static str, message: E| {
        alice.send(edit(id, message)).await.unwrap();
        ia.expect(WAIT, |m| {
            edit_echo(m).filter(|c| c.id == id).map(|c| match c.edit_map_message.as_ref()?.message.as_ref()? {
                E::ErrorCommandMessage(e) => Some(e.reason.clone()),
                _ => None,
            })
        })
        .await
        .unwrap()
    };
    let file = |property_id: &str| pb::UploadFileMessage {
        id: "file".into(),
        name: "doc.pdf".into(),
        property_id: property_id.into(),
        file: vec![1].into(),
        ..Default::default()
    };
    assert_eq!(send("cmd-file", E::UploadFileMessage(file("p"))).await, None);
    let entity = pb::UploadEntityMessage {
        file: vec![1].into(),
        id: "entity-1".into(),
        name: "Lamp".into(),
        image_path: "lamp.png".into(),
        ..Default::default()
    };
    assert_eq!(send("cmd-entity", E::UploadEntityMessage(entity)).await, None);
    assert!(world.join("private/files/doc-p.pdf").exists());
    assert!(world.join("assets/entities/lamp.png").exists() && world.join("assets/entities/entities.json").exists());
    assert!(!dir.join("private").exists() && !dir.join("assets").exists());

    // A property id that climbs into another world's folder is refused.
    let reason = send("cmd-escape", E::UploadFileMessage(file("/../../globex.maps.test/x"))).await;
    assert!(reason.is_some_and(|r| r.contains("Invalid property id")));
    assert!(!dir.join("globex.maps.test").exists());

    // Deleting the area that holds the file removes it from the world's folder.
    let property = serde_json::json!({"id": "p", "type": "openFile", "name": "doc.pdf", "newTab": false,
        "link": "http://acme.maps.test/private/files/doc-p.pdf"});
    let area = pb::CreateAreaMessage {
        id: "library".into(),
        width: 32,
        height: 32,
        properties: vec![wa_server::wire::json_to(&property)],
        ..Default::default()
    };
    assert_eq!(send("cmd-area", E::CreateAreaMessage(area)).await, None);
    let delete = pb::DeleteAreaMessage { id: "library".into() };
    assert_eq!(send("cmd-delete", E::DeleteAreaMessage(delete)).await, None);
    let gone = async {
        while world.join("private/files/doc-p.pdf").exists() {
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    };
    tokio::time::timeout(WAIT, gone).await.unwrap();
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn an_uploaded_sound_is_a_public_map_asset_that_firefox_can_play() {
    // 95f0b95567: "play audio" sounds go to assets/sounds, served without a token, with an audio type and ranges.
    use pb::edit_map_message::Message as E;
    let dir = std::env::temp_dir().join(format!("wa-rust-sounds-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    let wam = r#"{"version":"2.1.0","mapUrl":"./t.tmj","areas":[],"entities":{},"entityCollections":[]}"#;
    std::fs::write(dir.join("maps/t.wam"), wam).unwrap();
    let (server, maps) = start_with(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_MAP_EDITOR", "true"),
    ])
    .await;
    let (mut alice, mut ia) = bot(&server, "http://play.test/~/maps/t.wam", "Alice", 100, 100).await;
    let mut send = async |id: &'static str, message: E| {
        alice.send(edit(id, message)).await.unwrap();
        ia.expect(WAIT, |m| {
            edit_echo(m).filter(|c| c.id == id).map(|c| match c.edit_map_message.as_ref()?.message.as_ref()? {
                E::ErrorCommandMessage(e) => Some(e.reason.clone()),
                _ => None,
            })
        })
        .await
        .unwrap()
    };
    let id = "0b8e3b9e-4f0a-4c1e-9d5b-2a6f1c7e8d90";
    let upload = |name: &str, kind: i32| pb::UploadFileMessage {
        id: "file".into(),
        name: name.into(),
        property_id: id.into(),
        kind,
        file: (0..10u8).collect::<Vec<_>>().into(),
        ..Default::default()
    };
    let (document, sound_kind) = (pb::UploadedFileKind::Document as i32, pb::UploadedFileKind::Sound as i32);
    assert_eq!(send("cmd-sound", E::UploadFileMessage(upload("test-sound.mp3", sound_kind))).await, None);
    let sound = format!("assets/sounds/test-sound-{id}.mp3");
    assert!(dir.join(&sound).exists());
    // e2c5f174df: a format the kind does not accept, and a kind this version does not know, are refused.
    for (cmd, name, kind) in [
        ("cmd-mp3-as-document", "a.mp3", document),
        ("cmd-pdf-as-sound", "a.pdf", sound_kind),
        ("cmd-unknown-kind", "a.mp3", 42),
    ] {
        let refused = send(cmd, E::UploadFileMessage(upload(name, kind))).await;
        assert!(refused.is_some_and(|r| r.contains("Unsupported file") || r.contains("Unknown kind")), "{cmd}");
    }
    assert!(!dir.join("private").exists());
    assert_eq!(std::fs::read_dir(dir.join("assets/sounds")).unwrap().count(), 1);

    // No token: a sound is played by everyone the map broadcasts it to.
    let http = reqwest::Client::new();
    let whole = http.get(format!("{maps}/{sound}")).send().await.unwrap();
    assert_eq!(whole.status(), 200);
    assert_eq!(whole.headers()["content-type"], "audio/mpeg");
    assert_eq!(whole.headers()["accept-ranges"], "bytes");
    assert_eq!(whole.bytes().await.unwrap().len(), 10);
    let part = http.get(format!("{maps}/{sound}")).header("range", "bytes=2-4").send().await.unwrap();
    assert_eq!(part.status(), 206);
    assert_eq!(part.headers()["content-range"], "bytes 2-4/10");
    assert_eq!(part.bytes().await.unwrap().as_ref(), [2, 3, 4]);
    let past = http.get(format!("{maps}/{sound}")).header("range", "bytes=10-").send().await.unwrap();
    assert_eq!(past.status(), 416);
    assert_eq!(past.headers()["content-range"], "bytes */10");

    // Swapped for a URL, the uploaded sound goes.
    let property = |name: Option<&str>| {
        let mut p = serde_json::json!({"id": id, "type": "playAudio", "audioLink": format!("{maps}/{sound}")});
        if let Some(name) = name {
            p["audioName"] = name.into();
        }
        wa_server::wire::json_to(&p)
    };
    let area = |properties| pb::CreateAreaMessage {
        id: "hall".into(),
        width: 32,
        height: 32,
        properties,
        ..Default::default()
    };
    assert_eq!(send("cmd-area", E::CreateAreaMessage(area(vec![property(Some("test-sound.mp3"))]))).await, None);
    let modify = pb::ModifyAreaMessage {
        id: "hall".into(),
        properties: vec![property(None)],
        modify_properties: Some(true),
        ..Default::default()
    };
    assert_eq!(send("cmd-url", E::ModifyAreaMessage(modify)).await, None);
    let gone = async {
        while dir.join(&sound).exists() {
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    };
    tokio::time::timeout(WAIT, gone).await.unwrap();
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn what_a_player_sent_before_leaving_is_handled_before_it_leaves() {
    // 70d0a91b36: the back closed a joinRoom stream with messages still queued behind a slow handler, and lost
    // them (the last variable write of a player navigating away). Here a session reads its inbox to the end
    // before it leaves, and the room handles its commands in that order.
    use pb::client_to_server_message::Message as M;
    let dir = std::env::temp_dir().join(format!("wa-rust-last-write-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    let tmj = serde_json::json!({"layers": [{"type": "objectgroup", "objects": [
        {"name": "door", "class": "variable", "properties": [{"name": "default", "value": 0}, {"name": "persist", "value": true}]},
    ]}]});
    std::fs::write(dir.join("maps/v.tmj"), tmj.to_string()).unwrap();
    std::fs::write(
        dir.join("maps/v.wam"),
        r#"{"version":"1.0.0","mapUrl":"./v.tmj","areas":[],"entities":{},"entityCollections":[]}"#,
    )
    .unwrap();
    let (server, _maps) = start_with(&[("SECRET_KEY", "test"), ("STORAGE_DIRECTORY", dir.to_str().unwrap())]).await;
    let room = "http://play.test/~/maps/v.wam";
    let (_bob, mut ib) = bot(&server, room, "Bob", 3000, 3000).await;
    let (mut alice, _ia) = bot(&server, room, "Alice", 100, 100).await;

    for i in 1..=30 {
        alice
            .send(M::VariableMessage(pb::VariableMessage { name: "door".into(), value: i.to_string() }))
            .await
            .unwrap();
    }
    alice.close().await;
    ib.expect(WAIT, |m| match m {
        Incoming::Sub(Sub::VariableMessage(v)) if v.name == "door" && v.value == "30" => Some(()),
        _ => None,
    })
    .await
    .unwrap();
    let (carol, _ic) = bot(&server, room, "Carol", 200, 200).await;
    let door = carol.joined.variable.iter().find(|v| v.name == "door").map(|v| v.value.clone());
    assert_eq!(door.as_deref(), Some("30"));
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn room_variables_follow_the_map_rights_and_reach_who_may_read_them() {
    use pb::client_to_server_message::Message as M;
    let dir = std::env::temp_dir().join(format!("wa-rust-vars-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    std::fs::write(
        dir.join("maps/v.wam"),
        r#"{"version":"1.0.0","mapUrl":"./v.tmj","areas":[],"entities":{},"entityCollections":[]}"#,
    )
    .unwrap();
    let variable = |name: &str, props: serde_json::Value| serde_json::json!({"name": name, "class": "variable", "properties": props});
    let tmj = serde_json::json!({"layers": [{"type": "objectgroup", "objects": [
        variable("door", serde_json::json!([{"name": "default", "value": false}, {"name": "persist", "value": true}])),
        variable("secret", serde_json::json!([{"name": "readableBy", "value": "vip"}])),
        variable("locked", serde_json::json!([{"name": "writableBy", "value": "admin"}])),
    ]}]});
    std::fs::write(dir.join("maps/v.tmj"), tmj.to_string()).unwrap();
    let (server, _maps) = start_with(&[("SECRET_KEY", "test"), ("STORAGE_DIRECTORY", dir.to_str().unwrap())]).await;
    let room = "http://play.test/~/maps/v.wam";
    let var =
        |name: &str, value: &str| M::VariableMessage(pb::VariableMessage { name: name.into(), value: value.into() });
    let seen_var = |name: &'static str| {
        move |m: &Incoming| match m {
            Incoming::Sub(Sub::VariableMessage(v)) if v.name == name => Some(v.value.clone()),
            _ => None,
        }
    };

    // Defaults come with the room.
    let (mut alice, mut ia) = bot(&server, room, "Alice", 100, 100).await;
    assert_eq!(
        alice.joined.variable.iter().map(|v| (v.name.as_str(), v.value.as_str())).collect::<Vec<_>>(),
        [("door", "false")]
    );
    let (_bob, mut ib) = bot(&server, room, "Bob", 3000, 3000).await;

    // A change reaches everyone, the writer included, however far.
    alice.send(var("door", "true")).await.unwrap();
    assert_eq!(ib.expect(WAIT, seen_var("door")).await.unwrap(), "true");
    assert_eq!(ia.expect(WAIT, seen_var("door")).await.unwrap(), "true");
    // One readable by a tag nobody here has goes to nobody, but is kept.
    alice.send(var("secret", "\"s\"")).await.unwrap();
    alice.send(var("door", "false")).await.unwrap();
    ib.expect(WAIT, |m| (seen_var("door")(m).as_deref() == Some("false")).then_some(())).await.unwrap();
    assert!(ib.seen().iter().all(|m| seen_var("secret")(m).is_none()));
    let (carol, _ic) = bot(&server, room, "Carol", 200, 200).await;
    assert_eq!(carol.joined.variable.iter().map(|v| v.name.as_str()).collect::<Vec<_>>(), ["door"]);

    // Without the tag to write it: an error, then the connection ends (the map was read less than 10 s ago).
    alice.send(var("locked", "1")).await.unwrap();
    let error = ia
        .expect(WAIT, |m| match m {
            Incoming::Top(Top::ErrorMessage(e)) => Some(e.message.clone()),
            _ => None,
        })
        .await
        .unwrap();
    assert!(error.contains("Required tag: \"admin\""), "{error}");
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn players_reach_each_other_by_events_follows_invitations_items_and_emotes() {
    use pb::client_to_server_message::Message as M;
    let server = start().await;
    let room = "http://play.test/_/global/maps.test/social.json";
    let (mut alice, mut ia) = bot(&server, room, "Alice", 100, 100).await;
    let (mut bob, mut ib) = bot(&server, room, "Bob", 130, 100).await;
    let (_carol, mut ic) = bot(&server, room, "Carol", 3000, 3000).await;
    let (a, b) = (alice.user_id, bob.user_id);
    // Alice and Bob form a bubble.
    ia.expect(WAIT, |m| {
        matches!(m, Incoming::Sub(Sub::GroupUpdateMessage(g)) if g.user_ids.contains(&b)).then_some(())
    })
    .await
    .unwrap();

    // An event to the room reaches everyone, the sender included; a targeted one only its target.
    let event = |name: &str, targets: Vec<i32>| {
        pb::query_message::Query::SendEventQuery(pb::SendEventQuery {
            name: name.into(),
            data: None,
            target_user_ids: targets,
        })
    };
    let got = |name: &'static str| {
        move |m: &Incoming| match m {
            Incoming::Sub(Sub::ReceivedEventMessage(e)) if e.name == name => Some(e.sender_id),
            _ => None,
        }
    };
    let q = alice.query(event("hello", vec![])).await.unwrap();
    ia.expect(WAIT, answer_to(q)).await.unwrap();
    for inbox in [&mut ia, &mut ib, &mut ic] {
        assert_eq!(inbox.expect(WAIT, got("hello")).await.unwrap(), Some(a));
    }
    alice.query(event("psst", vec![b, 999])).await.unwrap();
    assert_eq!(ib.expect(WAIT, got("psst")).await.unwrap(), Some(a));
    alice.query(event("after", vec![])).await.unwrap();
    ic.expect(WAIT, got("after")).await.unwrap();
    assert!(ic.seen().iter().all(|m| got("psst")(m).is_none()));

    // Follow: the request reaches the bubble, the confirmation the leader, the abort both.
    alice.send(M::FollowRequestMessage(pb::FollowRequestMessage { leader: a, force_follow: true })).await.unwrap();
    ib.expect(WAIT, |m| matches!(m, Incoming::Top(Top::FollowRequestMessage(r)) if r.leader == a).then_some(()))
        .await
        .unwrap();
    bob.send(M::FollowConfirmationMessage(pb::FollowConfirmationMessage { leader: a, follower: b })).await.unwrap();
    ia.expect(WAIT, |m| matches!(m, Incoming::Top(Top::FollowConfirmationMessage(c)) if c.follower == b).then_some(()))
        .await
        .unwrap();
    alice.send(M::FollowAbortMessage(pb::FollowAbortMessage { leader: a, follower: 0 })).await.unwrap();
    ib.expect(WAIT, |m| matches!(m, Incoming::Top(Top::FollowAbortMessage(c)) if c.follower == b).then_some(()))
        .await
        .unwrap();

    // Items: everyone, the sender included.
    let item = pb::ItemEventMessage {
        item_id: 7,
        event: "toggle".into(),
        state_json: "true".into(),
        parameters_json: "{}".into(),
    };
    bob.send(M::ItemEventMessage(item)).await.unwrap();
    for inbox in [&mut ib, &mut ic] {
        inbox
            .expect(WAIT, |m| matches!(m, Incoming::Sub(Sub::ItemEventMessage(i)) if i.item_id == 7).then_some(()))
            .await
            .unwrap();
    }
    let (dave, _id) = bot(&server, room, "Dave", 200, 200).await;
    assert_eq!(dave.joined.item.iter().map(|i| (i.item_id, i.state_json.as_str())).collect::<Vec<_>>(), [(7, "true")]);

    // Emotes: emoji only, to who sees the player, not the player.
    bob.send(M::EmotePromptMessage(pb::EmotePromptMessage { emote: "not an emoji".into() })).await.unwrap();
    bob.send(M::EmotePromptMessage(pb::EmotePromptMessage { emote: "👋".into() })).await.unwrap();
    let emote = ia
        .expect(WAIT, |m| match m {
            Incoming::Sub(Sub::EmoteEventMessage(e)) => Some((e.actor_user_id, e.emote.clone())),
            _ => None,
        })
        .await
        .unwrap();
    assert_eq!(emote, (b, "👋".to_owned()));

    // Invitations: the fifth one to the same person within ten minutes is refused.
    let bob_uuid = ia
        .seen()
        .iter()
        .find_map(|m| match m {
            Incoming::Sub(Sub::UserJoinedMessage(u)) if u.user_id == b => Some(u.user_uuid.clone()),
            _ => None,
        })
        .unwrap();
    for _ in 0..4 {
        alice
            .send(M::MeetingInvitationRequestMessage(pb::MeetingInvitationRequestMessage {
                receiver_user_uuid: bob_uuid.clone(),
                receiver_user_id: None,
            }))
            .await
            .unwrap();
    }
    ib.expect(WAIT, |m| {
        matches!(m, Incoming::Top(Top::MeetingInvitationRequestReceivedMessage(r)) if r.sender_name == "Alice")
            .then_some(())
    })
    .await
    .unwrap();
    alice
        .send(M::MeetingInvitationRequestMessage(pb::MeetingInvitationRequestMessage {
            receiver_user_uuid: bob_uuid.clone(),
            receiver_user_id: None,
        }))
        .await
        .unwrap();
    ia.expect(WAIT, |m| matches!(m, Incoming::Top(Top::MeetingInvitationRequestTooHighMessage(_))).then_some(()))
        .await
        .unwrap();
}

#[tokio::test]
async fn map_storage_serves_with_and_without_path_prefix_and_the_protocol_hash_is_exposed() {
    let (server, maps) =
        start_with(&[("SECRET_KEY", "test"), ("PATH_PREFIX", "/map-storage/"), ("API_VERSION_HASH", "d2d82672")]).await;
    let http = reqwest::Client::new();
    assert_eq!(http.get(format!("{maps}/map-storage/ping")).send().await.unwrap().status(), 200);
    // The proxy usually strips the prefix (contrib/docker/tests/docker-compose.server.yaml).
    assert_eq!(http.get(format!("{maps}/ping")).send().await.unwrap().status(), 200);
    let version = http.get(format!("{server}/api-version")).send().await.unwrap();
    assert_eq!(version.text().await.unwrap(), "d2d82672");
}

/// A fake admin: who may enter (A3), the maps (A2), and the queries it was sent.
async fn fake_admin() -> (String, std::sync::Arc<parking_lot::Mutex<Vec<String>>>) {
    use axum::extract::RawQuery;
    let seen = std::sync::Arc::new(parking_lot::Mutex::new(Vec::new()));
    let log = seen.clone();
    let app = axum::Router::new()
        .route(
            "/api/room/access",
            axum::routing::get(move |RawQuery(q): RawQuery| {
                let log = log.clone();
                async move {
                    let q = q.unwrap_or_default();
                    log.lock().push(q.clone());
                    if q.contains("banned") {
                        return axum::Json(
                            serde_json::json!({"status": "error", "type": "error", "code": "USER_BANNED",
                            "title": "Banned", "subtitle": "", "details": "You were banned", "image": ""}),
                        );
                    }
                    axum::Json(serde_json::json!({
                        "status": "ok", "email": null, "userUuid": "admin-uuid-1", "tags": ["admin", "member"],
                        "visitCardUrl": "https://cards/1", "isCharacterTexturesValid": true,
                        "characterTextures": [{"id": "w1", "url": "https://wokas/w1.png"}],
                        "isCompanionTextureValid": true, "world": "acme", "userRoomToken": "urt-1", "canEdit": true,
                    }))
                }
            }),
        )
        .route(
            "/api/map",
            axum::routing::get(|| async {
                axum::Json(serde_json::json!({"group": "acme", "mapUrl": "http://maps.test/m.json"}))
            }),
        );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await });
    (url, seen)
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn outstanding_admin_queries_are_bounded_per_session() {
    use pb::answer_message::Answer;
    use pb::query_message::Query as Q;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use tokio::sync::Semaphore;

    const QUERY_LIMIT: usize = 32;
    let started = std::sync::Arc::new(Semaphore::new(0));
    let started_by_admin = started.clone();
    let started_count = std::sync::Arc::new(AtomicUsize::new(0));
    let count_admin = started_count.clone();
    let release_queries = std::sync::Arc::new(Semaphore::new(0));
    let release_admin = release_queries.clone();
    let admin_app = axum::Router::new()
        .route(
            "/api/room/access",
            axum::routing::get(|| async {
                axum::Json(serde_json::json!({
                    "status": "ok", "email": null, "userUuid": "admin-query-user", "tags": ["admin", "member"],
                    "visitCardUrl": null, "isCharacterTexturesValid": true, "characterTextures": [],
                    "isCompanionTextureValid": true, "world": "acme", "userRoomToken": "", "canEdit": false,
                }))
            }),
        )
        .route(
            "/api/map",
            axum::routing::get(|| async {
                axum::Json(serde_json::json!({"group": "acme", "mapUrl": "http://maps.test/m.json"}))
            }),
        )
        .route(
            "/api/room/tags",
            axum::routing::get(move || {
                let started = started_by_admin.clone();
                let count = count_admin.clone();
                let release = release_admin.clone();
                async move {
                    count.fetch_add(1, Ordering::Relaxed);
                    started.add_permits(1);
                    let permit = release.acquire().await.unwrap();
                    permit.forget();
                    axum::Json(vec!["admin"])
                }
            }),
        );
    let admin_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let admin_url = format!("http://{}", admin_listener.local_addr().unwrap());
    let (stop_admin, admin_stopped) = tokio::sync::oneshot::channel();
    let admin_server = tokio::spawn(async move {
        axum::serve(admin_listener, admin_app)
            .with_graceful_shutdown(async {
                let _ = admin_stopped.await;
            })
            .await
            .unwrap();
    });

    let config = Config::load(Env::new([("SECRET_KEY".to_owned(), "test".to_owned())].into_iter().collect())).unwrap();
    let mut state = AppState::new(config);
    state.admin = Some(wa_server::admin_api::AdminApi::with(
        &admin_url,
        "admin-token",
        serde_json::json!({}),
        reqwest::Client::new(),
    ));
    let play_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let server = format!("http://{}", play_listener.local_addr().unwrap());
    let (stop_play, play_stopped) = tokio::sync::oneshot::channel();
    let play_server = tokio::spawn(async move {
        axum::serve(play_listener, router(state))
            .with_graceful_shutdown(async {
                let _ = play_stopped.await;
            })
            .await
            .unwrap();
    });

    let (mut client, mut inbox) = bot(&server, "http://play.test/@/acme/world/lobby", "Alice", 100, 100).await;
    for _ in 0..QUERY_LIMIT {
        client.query(Q::RoomTagsQuery(pb::RoomTagsQuery {})).await.unwrap();
    }
    tokio::time::timeout(WAIT, started.acquire_many(QUERY_LIMIT as u32)).await.unwrap().unwrap().forget();

    let rejected_id = client.query(Q::RoomTagsQuery(pb::RoomTagsQuery {})).await.unwrap();
    let response = tokio::time::timeout(WAIT, inbox.expect(WAIT, answer_to(rejected_id))).await;
    release_queries.add_permits(QUERY_LIMIT);
    assert_eq!(started_count.load(Ordering::Relaxed), QUERY_LIMIT);
    match response {
        Ok(Ok(Answer::Error(error))) => {
            assert!(error.message.contains("Too many concurrent queries"), "{}", error.message)
        }
        Ok(Ok(answer)) => panic!("expected the overload error, got {answer:?}"),
        Ok(Err(error)) => panic!("no answer for the overloaded query: {error:?}"),
        Err(error) => panic!("timed out waiting for the overload error: {error}"),
    }

    client.close().await;
    let _ = stop_play.send(());
    let _ = stop_admin.send(());
    play_server.await.unwrap();
    admin_server.await.unwrap();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_slow_first_join_livekit_fetch_keeps_details_and_does_not_block_a_space_leave() {
    use tokio::sync::{Notify, Semaphore};

    let credentials_requested = std::sync::Arc::new(Notify::new());
    let requested = credentials_requested.clone();
    let release_credentials = std::sync::Arc::new(Semaphore::new(0));
    let release = release_credentials.clone();
    let credentials_finished = std::sync::Arc::new(Notify::new());
    let finished = credentials_finished.clone();
    let user_ids = std::sync::Arc::new(std::sync::atomic::AtomicU64::new(0));
    let next_user_id = user_ids.clone();
    let admin_app = axum::Router::new()
        .route(
            "/api/room/access",
            axum::routing::get(move || {
                let user_id = next_user_id.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                async move {
                    axum::Json(serde_json::json!({
                        "status": "ok", "email": null, "userUuid": format!("admin-uuid-{user_id}"), "tags": ["member"],
                        "visitCardUrl": null, "isCharacterTexturesValid": true, "characterTextures": [],
                        "isCompanionTextureValid": true, "world": "acme", "userRoomToken": "", "canEdit": false,
                    }))
                }
            }),
        )
        .route(
            "/api/map",
            axum::routing::get(|| async {
                axum::Json(serde_json::json!({"group": "acme", "mapUrl": "http://maps.test/m.json"}))
            }),
        )
        .route(
            "/api/livekit/credentials",
            axum::routing::get(move || {
                let requested = requested.clone();
                let release = release.clone();
                let finished = finished.clone();
                async move {
                    requested.notify_one();
                    let permit = release.acquire().await.unwrap();
                    permit.forget();
                    finished.notify_one();
                    axum::Json(serde_json::json!({
                        "livekitHost": "http://livekit.test", "livekitApiKey": "key",
                        "livekitApiSecret": "secret", "maxUsersForWebrtc": 4,
                    }))
                }
            }),
        );
    let admin_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let admin_url = format!("http://{}", admin_listener.local_addr().unwrap());
    let (stop_admin, admin_stopped) = tokio::sync::oneshot::channel();
    let admin_server = tokio::spawn(async move {
        axum::serve(admin_listener, admin_app)
            .with_graceful_shutdown(async {
                let _ = admin_stopped.await;
            })
            .await
            .unwrap();
    });

    let config = Config::load(Env::new([("SECRET_KEY".to_owned(), "test".to_owned())].into_iter().collect())).unwrap();
    let mut state = AppState::new(config);
    state.admin = Some(wa_server::admin_api::AdminApi::with(
        &admin_url,
        "admin-token",
        serde_json::json!({"api/livekit/credentials": "v1"}),
        reqwest::Client::new(),
    ));
    let spaces = state.spaces.clone();
    let play_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let server = format!("http://{}", play_listener.local_addr().unwrap());
    let (stop_play, play_stopped) = tokio::sync::oneshot::channel();
    let play_server = tokio::spawn(async move {
        axum::serve(play_listener, router(state))
            .with_graceful_shutdown(async {
                let _ = play_stopped.await;
            })
            .await
            .unwrap();
    });

    let (mut alice, mut inbox) = bot(&server, "http://play.test/@/acme/world/lobby", "Alice", 100, 100).await;
    let space_name = "slow-credentials-space";
    let alice_join_id = alice.join_space(space_name, &MEDIA).await.unwrap();
    tokio::time::timeout(WAIT, credentials_requested.notified()).await.unwrap();
    let space_key = format!("acme.{space_name}");
    let space_actor = spaces.get(&space_key).expect("space actor started the credential fetch");
    space_actor
        .send(wa_server::space_actor::SpaceCmd::Details {
            id: alice.space_user_id(),
            update: wa_core::space::DetailsUpdate { show_voice_indicator: Some(true), ..Default::default() },
        })
        .await
        .unwrap();
    let (mut bob, mut bob_inbox) = bot(&server, "http://play.test/@/acme/world/lobby", "Bob", 200, 100).await;
    bob.join_space(space_name, &MEDIA).await.unwrap();

    let leave_id = bob
        .query(pb::query_message::Query::LeaveSpaceQuery(pb::LeaveSpaceQuery { space_name: space_name.into() }))
        .await
        .unwrap();
    bob_inbox
        .expect(Duration::from_secs(1), |message| match message {
            Incoming::Top(Top::AnswerMessage(answer))
                if answer.id == leave_id
                    && matches!(answer.answer.as_ref(), Some(pb::answer_message::Answer::LeaveSpaceAnswer(_))) =>
            {
                Some(())
            }
            _ => None,
        })
        .await
        .unwrap();

    release_credentials.add_permits(1);
    tokio::time::timeout(WAIT, credentials_finished.notified()).await.unwrap();
    inbox
        .expect(WAIT, |message| match message {
            Incoming::Top(Top::AnswerMessage(answer))
                if answer.id == alice_join_id
                    && matches!(answer.answer.as_ref(), Some(pb::answer_message::Answer::JoinSpaceAnswer(_))) =>
            {
                Some(())
            }
            _ => None,
        })
        .await
        .unwrap();
    alice.watch_space(space_name).await.unwrap();
    let users = inbox
        .expect(WAIT, |message| match message {
            Incoming::Sub(Sub::InitSpaceUsersMessage(update)) if update.space_name == space_name => {
                Some(update.users.clone())
            }
            _ => None,
        })
        .await
        .unwrap();
    assert!(users.iter().any(|user| user.space_user_id == alice.space_user_id() && user.show_voice_indicator));
    alice.close().await;
    bob.close().await;
    let _ = stop_play.send(());
    let _ = stop_admin.send(());
    play_server.await.unwrap();
    admin_server.await.unwrap();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn room_refresh_reloads_admin_group_and_wam_metadata_before_notifying_users() {
    use axum::response::IntoResponse;
    use tokio::sync::{Notify, Semaphore};

    async fn group(actor: &wa_server::room_actor::RoomHandle) -> Option<String> {
        let (reply, answer) = tokio::sync::oneshot::channel();
        actor.send(wa_server::room_actor::RoomCmd::Group(reply)).await.ok()?;
        answer.await.ok().flatten()
    }
    async fn moderator_tag(actor: &wa_server::room_actor::RoomHandle, space: String) -> Option<String> {
        let (reply, answer) = tokio::sync::oneshot::channel();
        actor.send(wa_server::room_actor::RoomCmd::ModeratorTag { space, reply }).await.ok()?;
        answer.await.ok().flatten()
    }
    async fn room_variable(actor: &wa_server::room_actor::RoomHandle, name: &str) -> Option<String> {
        let (reply, answer) = tokio::sync::oneshot::channel();
        actor
            .send(wa_server::room_actor::RoomCmd::Api(wa_server::room_actor::RoomApiCmd::Read {
                name: name.into(),
                reply,
            }))
            .await
            .ok()?;
        answer.await.ok().flatten()
    }
    async fn save_room_variable(
        actor: &wa_server::room_actor::RoomHandle,
        name: &str,
        value: &str,
    ) -> Result<(), String> {
        let (reply, answer) = tokio::sync::oneshot::channel();
        actor
            .send(wa_server::room_actor::RoomCmd::Api(wa_server::room_actor::RoomApiCmd::Save {
                name: name.into(),
                value: value.into(),
                reply,
            }))
            .await
            .expect("the room actor should accept the variable write");
        answer.await.expect("the room actor should answer the variable write")
    }

    let dir = std::env::temp_dir().join(format!("wa-rust-room-refresh-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    let wam = |map: &str, tag: &str| {
        format!(
            r#"{{"version":"2.1.0","mapUrl":"./{map}.tmj","areas":[{{"id":"meeting","name":"","x":0,"y":0,"width":32,"height":32,"visible":true,"properties":[{{"id":"moderation","type":"livekitRoomProperty","roomName":"Board","livekitRoomAdminTag":"{tag}"}}]}}],"entities":{{}},"entityCollections":[]}}"#
        )
    };
    std::fs::write(dir.join("maps/a.wam"), wam("a", "old-chair")).unwrap();
    std::fs::write(dir.join("maps/b.wam"), wam("b", "new-chair")).unwrap();
    let tmj = r#"{"layers":[{"type":"objectgroup","objects":[{"name":"doorOpen","class":"variable","properties":[{"name":"default","value":true},{"name":"persist","value":true}]}]}]}"#;
    std::fs::write(dir.join("maps/a.tmj"), tmj).unwrap();
    std::fs::write(dir.join("maps/b.tmj"), tmj).unwrap();

    let details = std::sync::Arc::new(parking_lot::Mutex::new(serde_json::json!({
        "group": "old-world",
        "wamUrl": "http://maps.test/maps/a.wam",
    })));
    let next_details = details.clone();
    let block_next_map = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let block_map = block_next_map.clone();
    let fail_next_map = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let fail_map = fail_next_map.clone();
    let map_fetch_started = std::sync::Arc::new(Notify::new());
    let started = map_fetch_started.clone();
    let release_map = std::sync::Arc::new(Semaphore::new(0));
    let release = release_map.clone();
    let admin_app = axum::Router::new()
        .route(
            "/api/room/access",
            axum::routing::get(|| async {
                axum::Json(serde_json::json!({
                    "status": "ok", "email": null, "userUuid": "refresh-user", "tags": ["member"],
                    "visitCardUrl": null, "isCharacterTexturesValid": true, "characterTextures": [],
                    "isCompanionTextureValid": true, "world": "acme", "userRoomToken": "", "canEdit": true,
                }))
            }),
        )
        .route(
            "/api/map",
            axum::routing::get(move || {
                let details = next_details.clone();
                let block_map = block_map.clone();
                let fail_map = fail_map.clone();
                let started = started.clone();
                let release = release.clone();
                async move {
                    if block_map.swap(false, std::sync::atomic::Ordering::SeqCst) {
                        started.notify_one();
                        let permit = release.acquire().await.unwrap();
                        permit.forget();
                    }
                    if fail_map.swap(false, std::sync::atomic::Ordering::SeqCst) {
                        return axum::http::StatusCode::INTERNAL_SERVER_ERROR.into_response();
                    }
                    axum::Json(details.lock().clone()).into_response()
                }
            }),
        );
    let admin_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let admin_url = format!("http://{}", admin_listener.local_addr().unwrap());
    let (stop_admin, admin_stopped) = tokio::sync::oneshot::channel();
    let admin_server = tokio::spawn(async move {
        axum::serve(admin_listener, admin_app)
            .with_graceful_shutdown(async {
                let _ = admin_stopped.await;
            })
            .await
            .unwrap();
    });

    let config = Config::load(Env::new(
        [
            ("SECRET_KEY".to_owned(), "test".to_owned()),
            ("STORAGE_DIRECTORY".to_owned(), dir.to_str().unwrap().to_owned()),
            ("ADMIN_API_TOKEN".to_owned(), "refresh-token".to_owned()),
            ("ENABLE_MAP_EDITOR".to_owned(), "true".to_owned()),
        ]
        .into_iter()
        .collect(),
    ))
    .unwrap();
    let mut state = AppState::new(config);
    state.admin = Some(wa_server::admin_api::AdminApi::with(
        &admin_url,
        "remote-admin-token",
        serde_json::json!({}),
        reqwest::Client::new(),
    ));
    let play_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let server = format!("http://{}", play_listener.local_addr().unwrap());
    let play_app = router(state.clone());
    let (stop_play, play_stopped) = tokio::sync::oneshot::channel();
    let play_server = tokio::spawn(async move {
        axum::serve(play_listener, play_app)
            .with_graceful_shutdown(async {
                let _ = play_stopped.await;
            })
            .await
            .unwrap();
    });

    let room_url = "http://play.test/@/acme/world/lobby";
    let (mut alice, mut inbox) = bot(&server, room_url, "Alice", 100, 100).await;
    let actor = state.rooms.get(room_url).expect("the connected room should be active");
    assert_eq!(group(&actor).await.as_deref(), Some("old-world"));
    let meeting = wa_core::wam::slugify_jitsi_room_name("Board", room_url);
    assert_eq!(moderator_tag(&actor, meeting.clone()).await.as_deref(), Some("old-chair"));
    assert_eq!(room_variable(&actor, "doorOpen").await.as_deref(), Some("true"));

    std::fs::write(dir.join("maps/a.wam"), wam("a", "same-path-chair")).unwrap();
    *details.lock() = serde_json::json!({
        "group": "same-path-world",
        "wamUrl": "http://maps.test/maps/a.wam",
    });
    block_next_map.store(true, std::sync::atomic::Ordering::SeqCst);
    let response = reqwest::Client::new()
        .post(format!("{server}/room/refresh"))
        .header("Authorization", "refresh-token")
        .json(&serde_json::json!({"roomId": room_url}))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), reqwest::StatusCode::OK);
    tokio::time::timeout(WAIT, map_fetch_started.notified()).await.unwrap();
    let mailbox_response = tokio::time::timeout(Duration::from_secs(1), group(&actor)).await;
    release_map.add_permits(1);
    assert_eq!(
        mailbox_response.expect("the room mailbox answered during the Admin fetch").as_deref(),
        Some("old-world")
    );
    let same_path_version = inbox
        .expect(WAIT, |message| match message {
            Incoming::Top(Top::RefreshRoomMessage(refresh)) => Some(refresh.version_number),
            _ => None,
        })
        .await
        .unwrap();
    assert_eq!(group(&actor).await.as_deref(), Some("same-path-world"));
    assert_eq!(moderator_tag(&actor, meeting.clone()).await.as_deref(), Some("same-path-chair"));

    use pb::edit_map_message::Message as E;
    assert_eq!(save_room_variable(&actor, "doorOpen", "false").await, Ok(()));
    assert_eq!(room_variable(&actor, "doorOpen").await.as_deref(), Some("false"));
    inbox.clear();
    fail_next_map.store(true, std::sync::atomic::Ordering::SeqCst);
    block_next_map.store(true, std::sync::atomic::Ordering::SeqCst);
    let response = reqwest::Client::new()
        .post(format!("{server}/room/refresh"))
        .header("Authorization", "refresh-token")
        .json(&serde_json::json!({"roomId": room_url}))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), reqwest::StatusCode::OK);
    tokio::time::timeout(WAIT, map_fetch_started.notified()).await.unwrap();

    block_next_map.store(true, std::sync::atomic::Ordering::SeqCst);
    let response = reqwest::Client::new()
        .post(format!("{server}/room/refresh"))
        .header("Authorization", "refresh-token")
        .json(&serde_json::json!({"roomId": room_url}))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), reqwest::StatusCode::OK);
    assert_eq!(group(&actor).await.as_deref(), Some("same-path-world"));

    release_map.add_permits(1);
    tokio::time::timeout(WAIT, map_fetch_started.notified()).await.unwrap();
    inbox.clear();
    assert_eq!(group(&actor).await.as_deref(), Some("same-path-world"));
    assert_eq!(moderator_tag(&actor, meeting.clone()).await.as_deref(), Some("same-path-chair"));
    assert_eq!(room_variable(&actor, "doorOpen").await.as_deref(), Some("false"));
    assert!(save_room_variable(&actor, "notDefined", "1").await.is_err());

    let area = pb::CreateAreaMessage { id: "after-failed-refresh".into(), width: 32, ..Default::default() };
    alice.send(edit("edit-after-failed-refresh", E::CreateAreaMessage(area))).await.unwrap();
    let edit_result = inbox
        .expect(WAIT, |message| {
            edit_echo(message).filter(|command| command.id == "edit-after-failed-refresh").and_then(|command| {
                command.edit_map_message.as_ref()?.message.as_ref().map(|message| match message {
                    E::ErrorCommandMessage(error) => Err(error.reason.clone()),
                    _ => Ok(()),
                })
            })
        })
        .await
        .unwrap();
    assert_eq!(edit_result, Ok(()), "the active map should remain editable after an Admin error");

    release_map.add_permits(1);
    let recovered_version = inbox
        .expect(WAIT, |message| match message {
            Incoming::Top(Top::RefreshRoomMessage(refresh)) => Some(refresh.version_number),
            _ => None,
        })
        .await
        .unwrap();
    assert_eq!(recovered_version, same_path_version + 1);
    assert_eq!(group(&actor).await.as_deref(), Some("same-path-world"));
    assert_eq!(moderator_tag(&actor, meeting.clone()).await.as_deref(), Some("same-path-chair"));

    inbox.clear();
    *details.lock() = serde_json::json!({
        "group": "new-world",
        "wamUrl": "http://maps.test/maps/b.wam",
    });
    let response = reqwest::Client::new()
        .post(format!("{server}/room/refresh"))
        .header("Authorization", "refresh-token")
        .json(&serde_json::json!({"roomId": room_url}))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), reqwest::StatusCode::OK);
    inbox
        .expect(WAIT, |message| matches!(message, Incoming::Top(Top::RefreshRoomMessage(_))).then_some(()))
        .await
        .unwrap();

    assert_eq!(group(&actor).await.as_deref(), Some("new-world"));
    assert_eq!(moderator_tag(&actor, meeting).await.as_deref(), Some("new-chair"));

    drop(actor);
    alice.close().await;
    tokio::time::timeout(WAIT, async {
        while state.rooms.get(room_url).is_some() {
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await
    .unwrap();
    let _ = stop_play.send(());
    let _ = stop_admin.send(());
    play_server.await.unwrap();
    admin_server.await.unwrap();
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn room_refresh_keeps_join_move_and_leave_responsive_during_metadata_reload() {
    use futures_util::SinkExt;
    use tokio::sync::{Notify, Semaphore};
    use tokio_tungstenite::tungstenite::Message;

    async fn group(actor: &wa_server::room_actor::RoomHandle) -> Option<String> {
        let (reply, answer) = tokio::sync::oneshot::channel();
        actor.send(wa_server::room_actor::RoomCmd::Group(reply)).await.ok()?;
        answer.await.ok().flatten()
    }

    let details = std::sync::Arc::new(parking_lot::Mutex::new(serde_json::json!({
        "group": "old-world",
        "mapUrl": "http://127.0.0.1/map-data",
    })));
    let next_details = details.clone();
    let block_next_map = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let block_map = block_next_map.clone();
    let map_fetch_started = std::sync::Arc::new(Notify::new());
    let started = map_fetch_started.clone();
    let release_map = std::sync::Arc::new(Semaphore::new(0));
    let release = release_map.clone();
    let admin_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let admin_url = format!("http://{}", admin_listener.local_addr().unwrap());
    *details.lock() = serde_json::json!({
        "group": "old-world",
        "mapUrl": format!("{admin_url}/map-data"),
    });
    let admin_app = axum::Router::new()
        .route(
            "/api/room/access",
            axum::routing::get(|| async {
                axum::Json(serde_json::json!({
                    "status": "ok", "email": null, "userUuid": "refresh-user", "tags": ["member"],
                    "visitCardUrl": null, "isCharacterTexturesValid": true, "characterTextures": [],
                    "isCompanionTextureValid": true, "world": "acme", "userRoomToken": "", "canEdit": true,
                }))
            }),
        )
        .route(
            "/api/map",
            axum::routing::get(move || {
                let details = next_details.clone();
                async move { axum::Json(details.lock().clone()) }
            }),
        )
        .route(
            "/map-data",
            axum::routing::get(move || {
                let block_map = block_map.clone();
                let started = started.clone();
                let release = release.clone();
                async move {
                    if block_map.swap(false, std::sync::atomic::Ordering::SeqCst) {
                        started.notify_one();
                        let permit = release.acquire().await.unwrap();
                        permit.forget();
                    }
                    axum::Json(serde_json::json!({"layers": []}))
                }
            }),
        );
    let (stop_admin, admin_stopped) = tokio::sync::oneshot::channel();
    let admin_server = tokio::spawn(async move {
        axum::serve(admin_listener, admin_app)
            .with_graceful_shutdown(async {
                let _ = admin_stopped.await;
            })
            .await
            .unwrap();
    });

    let config = Config::load(Env::new(
        [
            ("SECRET_KEY".to_owned(), "test".to_owned()),
            ("ADMIN_API_TOKEN".to_owned(), "refresh-token".to_owned()),
            ("ADMIN_SOCKETS_TOKEN".to_owned(), "sockets-secret".to_owned()),
            ("STORE_VARIABLES_FOR_LOCAL_MAPS".to_owned(), "true".to_owned()),
        ]
        .into_iter()
        .collect(),
    ))
    .unwrap();
    let mut state = AppState::new(config);
    state.admin = Some(wa_server::admin_api::AdminApi::with(
        &admin_url,
        "remote-admin-token",
        serde_json::json!({}),
        reqwest::Client::new(),
    ));
    let play_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let server = format!("http://{}", play_listener.local_addr().unwrap());
    let play_app = router(state.clone());
    let (stop_play, play_stopped) = tokio::sync::oneshot::channel();
    let play_server = tokio::spawn(async move {
        axum::serve(play_listener, play_app)
            .with_graceful_shutdown(async {
                let _ = play_stopped.await;
            })
            .await
            .unwrap();
    });

    let room_url = "http://play.test/@/acme/world/lobby";
    let (mut alice, mut alice_inbox) = bot(&server, room_url, "Alice", 100, 100).await;
    let actor = state.rooms.get(room_url).expect("the connected room should be active");
    assert_eq!(group(&actor).await.as_deref(), Some("old-world"));

    let admin_ws = format!("{}/ws/admin/rooms", server.replacen("http", "ws", 1));
    let (mut room_admin, _) = tokio_tungstenite::connect_async(&admin_ws).await.unwrap();
    let jwt = wa_server::jwt::sign("sockets-secret", &serde_json::json!({"authorizedRoomIds": [room_url]}));
    let listen = serde_json::json!({"event": "listen", "roomIds": [room_url], "jwt": jwt}).to_string();
    room_admin.send(Message::Text(listen.into())).await.unwrap();
    assert_eq!(next(&mut room_admin).await["data"]["name"], "Alice");

    *details.lock() = serde_json::json!({
        "group": "new-world",
        "mapUrl": format!("{admin_url}/map-data"),
    });
    block_next_map.store(true, std::sync::atomic::Ordering::SeqCst);
    let response = reqwest::Client::new()
        .post(format!("{server}/room/refresh"))
        .header("Authorization", "refresh-token")
        .json(&serde_json::json!({"roomId": room_url}))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), reqwest::StatusCode::OK);
    tokio::time::timeout(WAIT, map_fetch_started.notified()).await.unwrap();

    let mailbox_response = tokio::time::timeout(Duration::from_secs(1), group(&actor)).await;
    if mailbox_response.is_err() {
        release_map.add_permits(1);
    }
    assert_eq!(
        mailbox_response.expect("the room mailbox answered during metadata reload").as_deref(),
        Some("old-world")
    );

    let bob_result = tokio::time::timeout(Duration::from_secs(1), bot(&server, room_url, "Bob", 400, 100)).await;
    if bob_result.is_err() {
        release_map.add_permits(1);
    }
    let (bob, mut bob_inbox) = bob_result.expect("a new player joined during metadata reload");
    let joined = tokio::time::timeout(Duration::from_secs(1), next(&mut room_admin)).await.unwrap();
    assert_eq!((joined["type"].as_str(), joined["data"]["name"].as_str()), (Some("MemberJoin"), Some("Bob")));

    let alice_id = alice.user_id;
    alice.move_to(130, 100, true, SCREEN).await.unwrap();
    bob_inbox
        .expect(Duration::from_secs(1), |message| match message {
            Incoming::Sub(Sub::UserMovedMessage(user))
                if user.user_id == alice_id && user.position.as_ref()?.x == 130 =>
            {
                Some(())
            }
            _ => None,
        })
        .await
        .unwrap();

    bob.close().await;
    let left = tokio::time::timeout(Duration::from_secs(1), next(&mut room_admin)).await.unwrap();
    assert_eq!(left["type"], "MemberLeave");

    release_map.add_permits(1);
    alice_inbox
        .expect(WAIT, |message| matches!(message, Incoming::Top(Top::RefreshRoomMessage(_))).then_some(()))
        .await
        .unwrap();
    assert_eq!(group(&actor).await.as_deref(), Some("new-world"));

    drop(room_admin);
    drop(actor);
    alice.close().await;
    tokio::time::timeout(WAIT, async {
        while state.rooms.get(room_url).is_some() {
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await
    .unwrap();
    let _ = stop_play.send(());
    let _ = stop_admin.send(());
    play_server.await.unwrap();
    admin_server.await.unwrap();
}

#[tokio::test]
async fn with_an_admin_the_room_access_decides_who_enters_and_as_whom() {
    let config =
        Config::load(Env::new([("SECRET_KEY", "test")].iter().map(|(k, v)| (k.to_string(), v.to_string())).collect()))
            .unwrap();
    let mut state = AppState::new(config);
    let (admin_url, seen) = fake_admin().await;
    state.admin =
        Some(wa_server::admin_api::AdminApi::with(&admin_url, "tok", serde_json::json!({}), reqwest::Client::new()));
    let play = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let server = format!("http://{}", play.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(play, router(state)).await });

    // The admin's identity, textures, token and rights are those the room gets.
    let room = "http://play.test/@/acme/world/lobby";
    let (alice, _ia) = bot(&server, room, "Alice", 100, 100).await;
    assert_eq!(alice.joined.user_room_token, "urt-1");
    assert!(alice.joined.can_edit);
    assert_eq!(alice.joined.character_textures[0].url, "https://wokas/w1.png");
    let asked = seen.lock().last().cloned().unwrap();
    assert!(asked.contains("playUri=http%3A%2F%2Fplay.test%2F%40%2Facme%2Fworld%2Flobby"), "{asked}");
    assert!(asked.contains("characterTextureIds%5B%5D=male1"), "{asked}");

    // An error of the admin (a ban, a full world) is the error screen the user sees.
    let refused = Bot::connect(Options {
        server: server.clone(),
        room_url: "http://play.test/@/acme/world/banned".into(),
        name: "Eve".into(),
        x: 0,
        y: 0,
        viewport: SCREEN,
        availability: 1,
        token: None,
        tab_id: None,
        connection_id: None,
    })
    .await;
    let Err(e) = refused else { panic!("a refused user must not enter") };
    assert!(format!("{e:?}").contains("You were banned") || format!("{e:?}").contains("closed"), "{e:?}");
}

#[tokio::test]
async fn each_tenant_has_its_own_maps_under_the_same_paths() {
    let dir = std::env::temp_dir().join(format!("wa-rust-tenants-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let (_server, maps) = start_with(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("USE_DOMAIN_NAME_IN_PATH", "true"),
        ("ENABLE_BEARER_AUTHENTICATION", "true"),
        ("AUTHENTICATION_TOKEN", "admin-token"),
    ])
    .await;
    let http = reqwest::Client::new();
    let wam = |name: &str| {
        format!(
            r#"{{"version":"2.1.0","mapUrl":"./m.tmj","areas":[],"entities":{{}},"entityCollections":[],"metadata":{{"name":"{name}"}}}}"#
        )
    };
    // The admin writes for a tenant with X-Forwarded-Host (or X-Map-Storage-Host).
    for (host, header, name) in
        [("acme.maps.test", "x-forwarded-host", "Acme"), ("globex.maps.test", "x-map-storage-host", "Globex")]
    {
        let r = http
            .put(format!("{maps}/maps/m.wam"))
            .bearer_auth("admin-token")
            .header(header, host)
            .header("content-type", "application/octet-stream")
            .body(wam(name))
            .send()
            .await
            .unwrap();
        assert!(r.status().is_success(), "{host}: {}", r.status());
    }
    assert!(dir.join("acme.maps.test/maps/m.wam").exists() && dir.join("globex.maps.test/maps/m.wam").exists());
    // Each one reads its own, by its host.
    for (host, name) in [("acme.maps.test", "Acme"), ("globex.maps.test:443", "Globex")] {
        let got: serde_json::Value =
            http.get(format!("{maps}/maps/m.wam")).header("host", host).send().await.unwrap().json().await.unwrap();
        assert_eq!(got["metadata"]["name"], name, "{host}");
        let list: serde_json::Value =
            http.get(format!("{maps}/maps")).header("host", host).send().await.unwrap().json().await.unwrap();
        assert_eq!(list["maps"].as_object().unwrap().keys().collect::<Vec<_>>(), ["maps/m.wam"], "{host}");
        assert_eq!(list["maps"]["maps/m.wam"]["metadata"]["name"], name);
    }
    // Nothing of a tenant for a host without maps, and no way out of a tenant's folder.
    let other = http.get(format!("{maps}/maps/m.wam")).header("host", "initech.maps.test").send().await.unwrap();
    assert_eq!(other.status(), 404);
    let escape =
        http.get(format!("{maps}/maps/m.wam")).header("x-forwarded-host", "acme.maps.test/..").send().await.unwrap();
    assert_eq!(escape.status(), 400);
    let _ = std::fs::remove_dir_all(&dir);
}

async fn next<
    S: futures_util::Stream<
            Item = Result<tokio_tungstenite::tungstenite::Message, tokio_tungstenite::tungstenite::Error>,
        > + Unpin,
>(
    admin: &mut S,
) -> serde_json::Value {
    use futures_util::StreamExt;
    let Ok(Some(Ok(tokio_tungstenite::tungstenite::Message::Text(t)))) = tokio::time::timeout(WAIT, admin.next()).await
    else {
        panic!("no admin event")
    };
    serde_json::from_str(&t).unwrap()
}

#[tokio::test]
async fn the_admin_socket_watches_rooms_and_bans_from_a_whole_world() {
    use futures_util::{SinkExt, StreamExt};
    use tokio_tungstenite::tungstenite::Message;
    let server = start_with(&[("SECRET_KEY", "test"), ("ADMIN_SOCKETS_TOKEN", "sockets-secret")]).await.0;
    let room = "http://play.test/@/acme/world/lobby";
    let (_alice, _ia) = bot(&server, room, "Alice", 100, 100).await;

    let ws = format!("{}/ws/admin/rooms", server.replacen("http", "ws", 1));
    let (mut admin, _) = tokio_tungstenite::connect_async(&ws).await.unwrap();
    let jwt = wa_server::jwt::sign("sockets-secret", &serde_json::json!({"authorizedRoomIds": [room]}));
    let listen = serde_json::json!({"event": "listen", "roomIds": [room], "jwt": jwt}).to_string();
    admin.send(Message::Text(listen.into())).await.unwrap();
    // Who is there already, then who comes.
    let first = next(&mut admin).await;
    assert_eq!(
        (first["type"].as_str(), first["data"]["name"].as_str(), first["data"]["roomId"].as_str()),
        (Some("MemberJoin"), Some("Alice"), Some(room))
    );
    let (_bob, mut ib) = bot(&server, room, "Bob", 3000, 3000).await;
    let second = next(&mut admin).await;
    assert_eq!(second["data"]["name"], "Bob");
    let bob_uuid = second["data"]["uuid"].as_str().unwrap().to_owned();

    // A ban for the world reaches the rooms of that world the token covers.
    let ban = serde_json::json!({"event": "banned", "world": "world", "message": {"userUuid": bob_uuid, "message": "Spam"}, "jwt": jwt});
    admin.send(Message::Text(ban.to_string().into())).await.unwrap();
    let banned = ib
        .expect(WAIT, |m| match m {
            Incoming::Top(Top::BanUserMessage(b)) => Some((b.r#type.clone(), b.message.clone())),
            _ => None,
        })
        .await
        .unwrap();
    assert_eq!(banned, ("banned".to_owned(), "Spam".to_owned()));
    assert_eq!(next(&mut admin).await["type"], "MemberLeave");

    // A room the token does not cover: refused, the socket closed (1008).
    let other = serde_json::json!({"event": "listen", "roomIds": ["http://play.test/@/other/w/r"], "jwt": jwt});
    admin.send(Message::Text(other.to_string().into())).await.unwrap();
    assert_eq!(next(&mut admin).await["type"], "Error");
    let closed = tokio::time::timeout(WAIT, admin.next()).await.unwrap();
    assert!(matches!(closed, Some(Ok(Message::Close(Some(ref f)))) if u16::from(f.code) == 1008), "{closed:?}");
}

/// An admin that takes analytics: each batch's events are kept, and a batch with an event marked "bad" is
/// refused (422), as the admin's validation would.
async fn analytics_admin() -> (String, std::sync::Arc<parking_lot::Mutex<Vec<serde_json::Value>>>) {
    let got = std::sync::Arc::new(parking_lot::Mutex::new(Vec::new()));
    let log = got.clone();
    let app = axum::Router::new()
        .route(
            "/api/room/access",
            axum::routing::get(|| async {
                axum::Json(serde_json::json!({
                    "status": "ok", "email": null, "visitCardUrl": null, "userUuid": "uuid-a", "tags": ["member"], "isCharacterTexturesValid": true,
                    "characterTextures": [], "isCompanionTextureValid": true, "world": "acme", "userRoomToken": "", "canEdit": false,
                }))
            }),
        )
        .route(
            "/api/analytics/events-batch",
            axum::routing::post(move |headers: axum::http::HeaderMap, axum::Json(batch): axum::Json<serde_json::Value>| {
                let log = log.clone();
                async move {
                    assert_eq!(headers["authorization"], "Bearer tok");
                    let events = batch["events"].as_array().cloned().unwrap_or_default();
                    if events.iter().any(|e| e["properties"]["bad"] == true) {
                        return axum::http::StatusCode::UNPROCESSABLE_ENTITY;
                    }
                    log.lock().extend(events);
                    axum::http::StatusCode::ACCEPTED
                }
            }),
        );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await });
    (url, got)
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn analytics_reach_the_admin_signed_checked_and_with_the_connection_session() {
    use pb::client_to_server_message::Message as M;
    let vars =
        [("SECRET_KEY", "test"), ("ANALYTICS_FLUSH_INTERVAL_MS", "100"), ("CLIENT_DISCONNECTION_RETENTION_MS", "0")];
    let config = Config::load(Env::new(vars.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect())).unwrap();
    let mut state = AppState::new(config);
    let (admin_url, got) = analytics_admin().await;
    let caps = serde_json::json!({"api/analytics/events-batch": "v1"});
    let admin = wa_server::admin_api::AdminApi::with(&admin_url, "tok", caps, reqwest::Client::new());
    state.analytics = wa_server::analytics::Analytics::new(&state.config, &admin, reqwest::Client::new());
    state.analytics.as_ref().unwrap().spawn(&state.config);
    state.admin = Some(admin);
    let play = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let server = format!("http://{}", play.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(play, router(state)).await });

    let (mut alice, _ia) = bot(&server, "http://play.test/@/acme/world/lobby", "Alice", 100, 100).await;
    let event = |name: &str, source: &str, id: &str, props: serde_json::Value| pb::AnalyticsEventMessage {
        event_name: name.into(),
        source: source.into(),
        client_event_time_ms: 1_760_000_000_000,
        event_id: id.into(),
        properties: Some(wa_server::wire::json_to(&props)),
    };
    let events = vec![
        event("onboarding.woka_validated", "front", "e1", serde_json::json!({"scene": "woka"})),
        // Signed by the server only, unknown, refused by the admin: none of them is stored.
        event("user.connected", "front", "e2", serde_json::json!({})),
        event("no.such.event", "front", "e3", serde_json::json!({})),
        event("onboarding.woka_validated", "front", "e4", serde_json::json!({"scene": "x", "bad": true})),
        event(
            "timed_event.open",
            "front",
            "o",
            serde_json::json!({"handle": "h1", "eventName": "cowebsite.closed", "properties": {"kind": "website"}}),
        ),
        event("timed_event.close", "front", "c", serde_json::json!({"handle": "h1", "endReason": "left_area"})),
    ];
    alice.send(M::AnalyticsEventReportMessage(pb::AnalyticsEventReportMessage { events })).await.unwrap();
    alice.close().await;

    let names =
        || got.lock().iter().map(|e| e["eventName"].as_str().unwrap_or_default().to_owned()).collect::<Vec<_>>();
    let deadline = std::time::Instant::now() + WAIT;
    while !names().contains(&"user.disconnected".to_owned()) && std::time::Instant::now() < deadline {
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    let mut seen = names();
    seen.sort();
    assert_eq!(
        seen,
        ["cowebsite.closed", "cowebsite.opened", "onboarding.woka_validated", "user.connected", "user.disconnected"]
    );
    let all = got.lock().clone();
    let by = |n: &str| all.iter().find(|e| e["eventName"] == n).unwrap().clone();
    let front = by("onboarding.woka_validated");
    assert_eq!(
        (front["source"].as_str(), front["userUuid"].as_str(), front["world"].as_str()),
        (Some("front"), Some("uuid-a"), Some("acme"))
    );
    assert_eq!(front["clientEventTime"], "2025-10-09T08:53:20.000Z");
    assert_eq!(front["spaceUserId"], format!("{}_{}", front["roomId"].as_str().unwrap(), front["userId"]));
    let closed = by("cowebsite.closed");
    assert_eq!(
        (closed["source"].as_str(), closed["properties"]["endReason"].as_str()),
        (Some("pusher"), Some("closed_by_client"))
    );
    assert_eq!(closed["properties"]["kind"], "website");
    let session = by("user.disconnected");
    assert_eq!(session["properties"]["disconnectReason"], "socket_closed");
    assert!(
        session["properties"]["durationSeconds"].is_u64() && session["properties"]["connectedAt"].is_string(),
        "{session}"
    );
}

#[tokio::test]
async fn an_admin_speaks_to_the_room_and_previews_a_ban_by_ip() {
    let config =
        Config::load(Env::new([("SECRET_KEY", "test")].iter().map(|(k, v)| (k.to_string(), v.to_string())).collect()))
            .unwrap();
    let mut state = AppState::new(config);
    let (admin_url, _) = fake_admin().await;
    state.admin =
        Some(wa_server::admin_api::AdminApi::with(&admin_url, "tok", serde_json::json!({}), reqwest::Client::new()));
    let play = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let server = format!("http://{}", play.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(play, router(state)).await });
    let room = "http://play.test/@/acme/world/lobby";
    // The fake admin tags everyone "admin".
    let (mut alice, mut ia) = bot(&server, room, "Alice", 100, 100).await;
    let (_bob, mut ib) = bot(&server, room, "Bob", 3000, 3000).await;

    // The announcement names its sender and leads to a place of the same site, or to none.
    for (content, join_url, received) in [
        ("{\"ops\":[]}", "#moveTo=stage", "http://play.test/@/acme/world/lobby#moveTo=stage"),
        ("elsewhere", "https://evil.test/#moveTo=stage", ""),
    ] {
        let global = pb::PlayGlobalMessage {
            r#type: "message".into(),
            content: content.into(),
            broadcast_to_world: false,
            join_url: join_url.into(),
        };
        alice.send(pb::client_to_server_message::Message::PlayGlobalMessage(global)).await.unwrap();
        let got = ib
            .expect(WAIT, |m| match m {
                Incoming::Top(Top::SendUserMessage(s)) if s.message == content => Some(s.clone()),
                _ => None,
            })
            .await
            .unwrap();
        assert_eq!(
            (got.r#type.as_str(), got.sender_name.as_str(), got.join_url.as_str()),
            ("message", "Alice", received)
        );
        assert!(!got.broadcast_to_world);
    }

    // Without a forwarded address the server does not know Bob's IP: nothing to ban by IP.
    let q = alice
        .query(pb::query_message::Query::BanIpPreviewQuery(pb::BanIpPreviewQuery {
            ban_user_uuid: "admin-uuid-1".into(),
        }))
        .await
        .unwrap();
    let answer = ia.expect(WAIT, answer_to(q)).await.unwrap();
    assert!(
        matches!(
            answer,
            pb::answer_message::Answer::BanIpPreviewAnswer(pb::BanIpPreviewAnswer { ip_known: false, .. })
        ),
        "{answer:?}"
    );
}

#[tokio::test]
async fn the_profile_pages_ask_the_provider_who_the_token_is() {
    // A provider that knows one access token.
    let provider = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let issuer = format!("http://{}", provider.local_addr().unwrap());
    let doc = serde_json::json!({
        "issuer": issuer, "authorization_endpoint": format!("{issuer}/auth"), "token_endpoint": format!("{issuer}/token"),
        "userinfo_endpoint": format!("{issuer}/userinfo"),
    });
    let app = axum::Router::new()
        .route("/.well-known/openid-configuration", axum::routing::get(move || async move { axum::Json(doc) }))
        .route(
            "/userinfo",
            axum::routing::get(|headers: axum::http::HeaderMap| async move {
                if headers["authorization"] != "Bearer good" {
                    return Err(axum::http::StatusCode::UNAUTHORIZED);
                }
                Ok(axum::Json(
                    serde_json::json!({"sub": "s", "email": "a@b.c", "name": "<b>Al</b>", "tags": ["admin", "x"]}),
                ))
            }),
        );
    tokio::spawn(async move { axum::serve(provider, app).await });
    let vars = [("SECRET_KEY", "test"), ("OPENID_CLIENT_ID", "c"), ("OPENID_CLIENT_ISSUER", issuer.as_str())];
    let server = start_with(&vars).await.0;
    let http = reqwest::Client::builder().redirect(reqwest::redirect::Policy::none()).build().unwrap();

    let page = http.get(format!("{server}/profile?accessToken=good")).send().await.unwrap().text().await.unwrap();
    assert!(
        page.contains("a@b.c")
            && page.contains("admin, x")
            && page.contains("&lt;b&gt;Al&lt;")
            && page.contains(&issuer),
        "{page}"
    );
    assert_eq!(http.get(format!("{server}/profile?accessToken=bad")).send().await.unwrap().status(), 500);

    // Without an admin, the callback leads to that page.
    let claims =
        wa_server::jwt::Claims { identifier: "a@b.c".into(), access_token: Some("good".into()), ..Default::default() };
    let token = wa_server::jwt::create("test", claims);
    let r =
        http.get(format!("{server}/profile-callback?token={token}&playUri=http://play.test/r")).send().await.unwrap();
    assert_eq!(
        (r.status().as_u16(), r.headers()["location"].to_str().unwrap()),
        (302, "/profile?accessToken=good&playUri=http://play.test/r")
    );
    let r = http.get(format!("{server}/profile-callback?token=nope&playUri=x")).send().await.unwrap();
    assert_eq!(r.status(), 500);
}

#[tokio::test]
async fn only_the_page_service_worker_comes_from_the_front_container() {
    let front = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let front_url = format!("http://{}", front.local_addr().unwrap());
    let app = axum::Router::new().fallback(|| async { "from the front" });
    tokio::spawn(async move { axum::serve(front, app).await });
    let server = start_with(&[("SECRET_KEY", "test"), ("ASSETS_INTERNAL_URL", front_url.as_str())]).await.0;
    let get = |path: &'static str| {
        let url = format!("{server}{path}");
        async move { reqwest::get(url).await.unwrap() }
    };
    assert_eq!(get("/service-worker-prod.js").await.text().await.unwrap(), "from the front");
    for gone in ["/service-worker-dev.js", "/notification-service-worker.js"] {
        let r = get(gone).await;
        assert_ne!(r.text().await.unwrap(), "from the front", "{gone}");
    }
}

#[tokio::test]
async fn the_manifest_uses_konclui_brand_and_server_json_contains_only_version() {
    let server =
        start_with(&[("SECRET_KEY", "test"), ("PUSHER_URL", "http://play.test"), ("SERVER_NAME", "Ours")]).await.0;
    let http = reqwest::Client::new();
    let r = http
        .get(format!("{server}/manifest.json?url=http://play.test/_/global/maps.test/m.json"))
        .header("Host", "play.test")
        .send()
        .await
        .unwrap();
    assert_eq!(r.headers()["content-type"], "application/manifest+json; charset=utf-8");
    let m: serde_json::Value = r.json().await.unwrap();
    assert_eq!((m["name"].as_str(), m["start_url"].as_str()), (Some("Koncluí"), Some("/_/global/maps.test/m.json")));
    assert_eq!(m["icons"][0]["src"], "/static/images/konclui/icon-512x512.png");
    assert_eq!(http.get(format!("{server}/manifest.json")).send().await.unwrap().status(), 400);
    let card: serde_json::Value = http.get(format!("{server}/server.json")).send().await.unwrap().json().await.unwrap();
    assert_eq!(card, serde_json::json!({"version": "1.0.0-dev"}));
}

#[tokio::test]
async fn an_openid_login_needs_a_signed_id_token_with_this_logins_nonce() {
    // The provider signs its id_tokens with the client secret (HS256); `wrong` makes it send another nonce.
    let provider = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let issuer = format!("http://{}", provider.local_addr().unwrap());
    let nonce = std::sync::Arc::new(parking_lot::Mutex::new((String::new(), false)));
    let doc = serde_json::json!({
        "issuer": issuer, "authorization_endpoint": format!("{issuer}/auth"), "token_endpoint": format!("{issuer}/token"),
        "userinfo_endpoint": format!("{issuer}/userinfo"), "jwks_uri": format!("{issuer}/jwks"),
    });
    let (iss, n) = (issuer.clone(), nonce.clone());
    let app = axum::Router::new()
        .route("/.well-known/openid-configuration", axum::routing::get(move || async move { axum::Json(doc) }))
        .route(
            "/token",
            axum::routing::post(move || {
                let (iss, n) = (iss.clone(), n.clone());
                async move {
                    let (nonce, wrong) = n.lock().clone();
                    let claims = serde_json::json!({"iss": iss, "aud": "c", "sub": "s", "exp": wa_server::jwt::now_secs() + 300,
                        "nonce": if wrong { "other".to_owned() } else { nonce }});
                    let id_token = jsonwebtoken::encode(&jsonwebtoken::Header::default(), &claims, &jsonwebtoken::EncodingKey::from_secret(b"sec")).unwrap();
                    axum::Json(serde_json::json!({"access_token": "good", "id_token": id_token, "token_type": "Bearer"}))
                }
            }),
        )
        .route("/userinfo", axum::routing::get(|| async { axum::Json(serde_json::json!({"sub": "s", "email": "a@b.c"})) }));
    tokio::spawn(async move { axum::serve(provider, app).await });

    let play = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let server = format!("http://{}", play.local_addr().unwrap());
    let vars = [
        ("SECRET_KEY", "test"),
        ("OPENID_CLIENT_ID", "c"),
        ("OPENID_CLIENT_SECRET", "sec"),
        ("OPENID_CLIENT_ISSUER", issuer.as_str()),
        ("PUSHER_URL", server.as_str()),
    ];
    let config = Config::load(Env::new(vars.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect())).unwrap();
    let state = AppState::new(config);
    tokio::spawn(async move { axum::serve(play, router(state)).await });
    let http = reqwest::Client::builder().redirect(reqwest::redirect::Policy::none()).build().unwrap();
    let play_uri = format!("{server}/_/global/maps.test/m.json");

    let login = || async {
        let r = http.get(format!("{server}/login-screen")).query(&[("playUri", &play_uri)]).send().await.unwrap();
        let location = reqwest::Url::parse(r.headers()["location"].to_str().unwrap()).unwrap();
        let param = |k: &str| location.query_pairs().find(|(n, _)| n == k).map(|(_, v)| v.into_owned()).unwrap();
        let cookies: Vec<String> = r
            .headers()
            .get_all("set-cookie")
            .iter()
            .map(|c| c.to_str().unwrap().split(';').next().unwrap().to_owned())
            .collect();
        (param("state"), param("nonce"), cookies.join("; "))
    };
    let callback = |state: String, cookies: String| {
        let http = http.clone();
        let url = format!("{server}/openid-callback?code=x&state={state}");
        async move { http.get(url).header("Cookie", cookies).send().await.unwrap() }
    };

    let (st, n, cookies) = login().await;
    *nonce.lock() = (n.clone(), false);
    let ok = callback(st, cookies.clone()).await;
    assert_eq!(ok.status(), 302, "{:?}", ok.text().await);
    assert!(ok.headers()["location"].to_str().unwrap().starts_with(&format!("{play_uri}?token=")));
    // The verifier is sealed: not in clear in the cookie.
    assert!(!cookies.contains(&n), "{cookies}");

    // Another nonce, or a cookie the browser changed: refused.
    let (st, n, cookies) = login().await;
    *nonce.lock() = (n, true);
    assert_eq!(callback(st.clone(), cookies.clone()).await.status(), 500);
    let tampered = cookies.replacen("code_verifier=", "code_verifier=A", 1);
    nonce.lock().1 = false;
    assert_eq!(callback(st.clone(), tampered).await.status(), 500);
    // Without the state cookie: refused too.
    let no_state: Vec<&str> = cookies.split("; ").filter(|c| !c.starts_with("oidc_state=")).collect();
    assert_eq!(callback(st, no_state.join("; ")).await.status(), 500);
}

/// A provider whose access tokens expire: only `fresh` is accepted, and the refresh token `r1` gets it, rotated to
/// `r2`. It records what is revoked.
async fn expiring_provider() -> (String, std::sync::Arc<parking_lot::Mutex<Vec<String>>>) {
    let provider = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let issuer = format!("http://{}", provider.local_addr().unwrap());
    let doc = serde_json::json!({
        "issuer": issuer, "authorization_endpoint": format!("{issuer}/auth"), "token_endpoint": format!("{issuer}/token"),
        "userinfo_endpoint": format!("{issuer}/userinfo"), "revocation_endpoint": format!("{issuer}/revoke"),
    });
    let revoked = std::sync::Arc::new(parking_lot::Mutex::new(Vec::new()));
    let log = revoked.clone();
    let app = axum::Router::new()
        .route("/.well-known/openid-configuration", axum::routing::get(move || async move { axum::Json(doc) }))
        .route(
            "/userinfo",
            axum::routing::get(|headers: axum::http::HeaderMap| async move {
                if headers["authorization"] != "Bearer fresh" {
                    return Err(axum::http::StatusCode::UNAUTHORIZED);
                }
                Ok(axum::Json(serde_json::json!({"sub": "s", "email": "a@b.c", "username": "New", "tags": ["member"]})))
            }),
        )
        .route(
            "/token",
            axum::routing::post(|body: String| async move {
                if body != "grant_type=refresh_token&refresh_token=r1" {
                    return Err(axum::http::StatusCode::BAD_REQUEST);
                }
                Ok(axum::Json(
                    serde_json::json!({"access_token": "fresh", "refresh_token": "r2", "token_type": "Bearer"}),
                ))
            }),
        )
        .route(
            "/revoke",
            axum::routing::post(move |body: String| {
                let log = log.clone();
                async move { log.lock().push(body) }
            }),
        );
    tokio::spawn(async move { axum::serve(provider, app).await });
    (issuer, revoked)
}

#[tokio::test]
async fn an_expired_openid_access_token_is_renewed_before_the_admin_call_with_fresh_claims_and_revoked_on_logout() {
    let (issuer, revoked) = expiring_provider().await;
    let (admin_url, seen) = fake_admin().await;
    let vars = [
        ("SECRET_KEY", "test"),
        ("OPENID_CLIENT_ID", "c"),
        ("OPENID_CLIENT_ISSUER", issuer.as_str()),
        ("OPENID_ACCESS_TYPE", "offline"),
        ("PUSHER_URL", "http://play.test"),
    ];
    let serve = |with_admin: bool| {
        let config =
            Config::load(Env::new(vars.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect())).unwrap();
        let mut state = AppState::new(config);
        if with_admin {
            state.admin = Some(wa_server::admin_api::AdminApi::with(
                &admin_url,
                "tok",
                serde_json::json!({}),
                reqwest::Client::new(),
            ));
        }
        async move {
            let play = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
            let server = format!("http://{}", play.local_addr().unwrap());
            tokio::spawn(async move { axum::serve(play, router(state)).await });
            server
        }
    };
    let http = reqwest::Client::builder().redirect(reqwest::redirect::Policy::none()).build().unwrap();
    let play_uri = "http://play.test/_/global/maps.test/m.json";
    let token = |refresh: Option<&str>| {
        wa_server::jwt::create(
            "test",
            wa_server::jwt::Claims {
                identifier: "a@b.c".into(),
                access_token: Some("stale".into()),
                username: Some("Old".into()),
                tags: Some(vec!["admin".into()]),
                encrypted_refresh_token: refresh.map(|r| wa_server::oidc::seal("test", r)),
                ..Default::default()
            },
        )
    };
    let me = |server: String, token: String| {
        let http = http.clone();
        async move {
            http.get(format!("{server}/me"))
                .query(&[("token", token.as_str()), ("playUri", play_uri)])
                .send()
                .await
                .unwrap()
        }
    };

    // The login asks Google-style providers for a refresh token.
    let local = serve(false).await;
    let login = http.get(format!("{local}/login-screen")).query(&[("playUri", play_uri)]).send().await.unwrap();
    assert!(login.headers()["location"].to_str().unwrap().contains("access_type=offline"));

    // Refused access token, no refresh token: the auth token is no good.
    assert_eq!(me(local.clone(), token(None)).await.status(), 401);
    // With one: renewed, and the new auth token carries the provider's current claims, not the old tags.
    let r: serde_json::Value = me(local.clone(), token(Some("r1"))).await.json().await.unwrap();
    let renewed = wa_server::jwt::verify("test", r["authToken"].as_str().unwrap()).unwrap();
    assert_eq!(renewed.access_token.as_deref(), Some("fresh"));
    assert_eq!((renewed.username.as_deref(), renewed.tags.clone()), (Some("New"), Some(vec!["member".to_owned()])));
    assert_eq!(r["tags"], serde_json::json!(["member"]));
    assert!(!renewed.encrypted_refresh_token.as_deref().unwrap().contains("r2"), "sealed, not in clear");

    // With an admin, it gets the renewed access token, not the expired one.
    let with_admin = serve(true).await;
    let r = me(with_admin, token(Some("r1"))).await;
    assert_eq!(r.status(), 200);
    let asked = seen.lock().last().cloned().unwrap();
    assert!(asked.contains("accessToken=fresh"), "{asked}");

    // Logout revokes the access token and the (rotated) refresh token.
    let renewed_token = wa_server::jwt::create("test", renewed);
    let out = http
        .get(format!("{local}/logout"))
        .query(&[("playUri", play_uri), ("token", renewed_token.as_str())])
        .send()
        .await
        .unwrap();
    assert_eq!(out.status(), 302);
    assert_eq!(*revoked.lock(), ["token=fresh", "token=r2&token_type_hint=refresh_token"]);
}

#[tokio::test]
async fn a_wam_patch_is_read_like_body_parser_reads_json() {
    let dir = std::env::temp_dir().join(format!("wa-rust-patch-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let (_server, maps) = start_with(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_BEARER_AUTHENTICATION", "true"),
        ("AUTHENTICATION_TOKEN", "t"),
        ("BODY_PARSER_JSON_SIZE_LIMIT", "1kb"),
    ])
    .await;
    let http = reqwest::Client::new();
    let wam = r#"{"version":"2.1.0","mapUrl":"./m.tmj","areas":[],"entities":{},"entityCollections":[],"metadata":{"name":"a"}}"#;
    let put =
        http.put(format!("{maps}/m.wam")).bearer_auth("t").header("content-type", "application/octet-stream").body(wam);
    assert!(put.send().await.unwrap().status().is_success());
    let patch = |ty: &'static str, body: String| {
        http.patch(format!("{maps}/m.wam")).bearer_auth("t").header("content-type", ty).body(body).send()
    };
    let ops = r#"[{"op":"replace","path":"/metadata/name","value":"b"}]"#.to_owned();
    assert_eq!(patch("application/json-patch+json", ops.clone()).await.unwrap().status(), 200);
    assert_eq!(patch("application/json; charset=utf-8", ops.clone()).await.unwrap().status(), 200);
    // Another type is not read: no patch.
    assert_eq!(patch("text/plain", ops).await.unwrap().status(), 400);
    let big = format!(r#"[{{"op":"replace","path":"/metadata/name","value":"{}"}}]"#, "x".repeat(2048));
    assert_eq!(patch("application/json", big).await.unwrap().status(), 413);
    let invalid = patch("application/json", "\"a string\"".into()).await.unwrap();
    assert_eq!(invalid.status(), 400);
    assert_eq!(invalid.text().await.unwrap(), "Invalid JSON body");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn zip_validation_finishes_while_storage_writes_are_held() {
    let dir = std::env::temp_dir().join(format!("wa-rust-zip-lock-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let (_server, maps, state) = start_state(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_BEARER_AUTHENTICATION", "true"),
        ("AUTHENTICATION_TOKEN", "t"),
    ])
    .await;
    let held = state.storage.hold_writes().await;
    let zip = zip_of(&[("maps/bad.wam", "[]")]);
    let mut body = b"--XyZ\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.zip\"\r\n\r\n".to_vec();
    body.extend_from_slice(&zip);
    body.extend_from_slice(b"\r\n--XyZ--\r\n");
    let response = tokio::time::timeout(
        Duration::from_millis(500),
        reqwest::Client::new()
            .post(format!("{maps}/upload"))
            .bearer_auth("t")
            .header("content-type", "multipart/form-data; boundary=XyZ")
            .body(body)
            .send(),
    )
    .await
    .expect("ZIP parsing and validation must not wait for the global storage write lock")
    .unwrap();
    assert_eq!(response.status(), 400);
    drop(held);
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn rejected_resume_does_not_strand_the_original_transport_retention() {
    use futures_util::StreamExt;
    use tokio_tungstenite::tungstenite::client::IntoClientRequest;
    use tokio_tungstenite::tungstenite::http::HeaderValue;

    let (server, _, state) = start_state(&[("SECRET_KEY", "test"), ("CLIENT_DISCONNECTION_RETENTION_MS", "50")]).await;
    let room = "http://play.test/_/global/maps.test/resume.json";
    let connection_id = "resume-connection";
    let token = wa_server::jwt::create(
        "test",
        wa_server::jwt::Claims { identifier: "resume-user".into(), ..Default::default() },
    );
    let request = |last_received: Option<u32>| {
        let mut url = reqwest::Url::parse(&format!("{}/ws/room", server.replacen("http", "ws", 1))).unwrap();
        {
            let mut query = url.query_pairs_mut();
            query
                .append_pair("roomId", room)
                .append_pair("version", "dev")
                .append_pair("chatID", "")
                .append_pair("roomName", "")
                .append_pair("cameraState", "false")
                .append_pair("microphoneState", "false")
                .append_pair("tabId", "resume-tab")
                .append_pair("connectionId", connection_id);
            if let Some(last_received) = last_received {
                query.append_pair("lastReceivedNonce", &last_received.to_string());
            }
        }
        let mut request = url.as_str().into_client_request().unwrap();
        request.headers_mut().insert("Sec-WebSocket-Protocol", HeaderValue::from_str(&token).unwrap());
        request
    };

    let (old_transport, _) = tokio_tungstenite::connect_async(request(None)).await.unwrap();
    let session = tokio::time::timeout(WAIT, async {
        loop {
            if let Some(session) = state.sessions.get(connection_id) {
                break session.clone();
            }
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    })
    .await
    .unwrap();

    let (mut rejected_transport, _) = tokio_tungstenite::connect_async(request(Some(u32::MAX))).await.unwrap();
    let rejected = tokio::time::timeout(WAIT, rejected_transport.next()).await.unwrap().unwrap().unwrap();
    assert!(matches!(rejected, tokio_tungstenite::tungstenite::Message::Close(_)));
    drop(rejected_transport);
    drop(old_transport);

    tokio::time::timeout(WAIT, async {
        while !session.is_ended() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    })
    .await
    .expect("the original transport's retention timer must still end the session");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn concurrent_wam_patches_apply_to_the_latest_file() {
    let dir = std::env::temp_dir().join(format!("wa-rust-patch-race-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let (_server, maps, state) = start_state(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_BEARER_AUTHENTICATION", "true"),
        ("AUTHENTICATION_TOKEN", "t"),
    ])
    .await;
    let http = reqwest::Client::new();
    let initial = r#"{"version":"2.1.0","mapUrl":"./m.tmj","areas":[],"entities":{},"entityCollections":[],"metadata":{"left":"old-left","right":"old-right"}}"#;
    assert!(
        http.put(format!("{maps}/m.wam"))
            .bearer_auth("t")
            .header("content-type", "application/octet-stream")
            .body(initial)
            .send()
            .await
            .unwrap()
            .status()
            .is_success()
    );

    let held = state.storage.hold_writes().await;
    let barrier = std::sync::Arc::new(tokio::sync::Barrier::new(3));
    let send_patch = |field: &'static str, value: &'static str| {
        let barrier = barrier.clone();
        let client = http.clone();
        let url = format!("{maps}/m.wam");
        async move {
            let body = serde_json::to_vec(&serde_json::json!([
                {"op": "replace", "path": format!("/metadata/{field}"), "value": value}
            ]))
            .unwrap();
            let stream = futures_util::stream::once(async move {
                barrier.wait().await;
                Ok::<_, std::io::Error>(body)
            });
            client
                .patch(url)
                .bearer_auth("t")
                .header("content-type", "application/json")
                .body(reqwest::Body::wrap_stream(stream))
                .send()
                .await
                .unwrap()
        }
    };
    let left = tokio::spawn(send_patch("left", "updated-left"));
    let right = tokio::spawn(send_patch("right", "updated-right"));
    barrier.wait().await;
    drop(held);
    let (left, right) = tokio::join!(left, right);
    assert_eq!(left.unwrap().status(), 200);
    assert_eq!(right.unwrap().status(), 200);

    let saved: serde_json::Value = serde_json::from_slice(&std::fs::read(dir.join("m.wam")).unwrap()).unwrap();
    assert_eq!(saved["metadata"]["left"], "updated-left");
    assert_eq!(saved["metadata"]["right"], "updated-right");
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn the_debug_routes_of_the_back_answer_with_its_token() {
    let server = start_with(&[("SECRET_KEY", "test"), ("ADMIN_API_TOKEN", "t")]).await.0;
    let (_alice, _ia) = bot(&server, "http://play.test/_/global/maps.test/e2e.json", "Alice", 100, 100).await;
    let http = reqwest::Client::new();
    let dump = http.get(format!("{server}/dump?token=t")).send().await.unwrap().text().await.unwrap();
    assert!(dump.contains("\"name\":\"Alice\"") && dump.contains("\"roomUrl\""), "{dump}");
    assert_eq!(http.get(format!("{server}/dump?token=no")).send().await.unwrap().status(), 401);
    let close = |q: &str| http.post(format!("{server}/debug/close-space-connection?token=t{q}")).send();
    assert_eq!(close("").await.unwrap().status(), 400);
    assert_eq!(close("&spaceName=nowhere.none").await.unwrap().status(), 500);
}

#[tokio::test]
async fn a_message_of_the_admin_api_is_one_the_front_displays() {
    let server = start_with(&[("SECRET_KEY", "test"), ("ADMIN_API_TOKEN", "t")]).await.0;
    let room = "http://play.test/_/global/maps.test/e2e.json";
    let (_alice, mut ia) = bot(&server, room, "Alice", 100, 100).await;
    let body = serde_json::json!({"text": "Closing in 5 minutes", "type": "message", "targets": [room]});
    let sent = reqwest::Client::new()
        .post(format!("{server}/message"))
        .header("Authorization", "t")
        .json(&body)
        .send()
        .await
        .unwrap();
    assert_eq!(sent.status(), 200);
    let got = ia
        .expect(WAIT, |m| match m {
            Incoming::Top(Top::SendUserMessage(s)) => Some(s.clone()),
            _ => None,
        })
        .await
        .unwrap();
    // The type the front shows; no sender and no place, since no player sent it.
    assert_eq!((got.r#type.as_str(), got.message.as_str()), ("message", "Closing in 5 minutes"));
    assert!(got.sender_name.is_empty() && got.sender_textures.is_empty() && got.join_url.is_empty());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn only_an_admin_kicks_and_forces_a_mute_in_a_space() {
    use pb::private_space_event::Event as P;
    let server = start().await;
    let room = "http://play.test/_/global/maps.test/e2e.json";
    let admin_token = wa_server::jwt::create(
        "test",
        wa_server::jwt::Claims {
            identifier: "admin@test".into(),
            tags: Some(vec!["admin".into()]),
            ..Default::default()
        },
    );
    let connect = |name: &str, token: Option<String>, x: i32| {
        Bot::connect(Options {
            server: server.clone(),
            room_url: room.into(),
            name: name.into(),
            x,
            y: 100,
            viewport: SCREEN,
            availability: 1,
            token,
            tab_id: None,
            connection_id: None,
        })
    };
    let (mut alice, sa) = connect("Alice", Some(admin_token), 100).await.unwrap();
    let (mut bob, sb) = connect("Bob", None, 3000).await.unwrap();
    let (mut ia, mut ib) = (Inbox::spawn(sa), Inbox::spawn(sb));
    for (bot, inbox) in [(&mut alice, &mut ia), (&mut bob, &mut ib)] {
        let q = bot.join_space("s", &[]).await.unwrap();
        inbox.expect(WAIT, answer_to(q)).await.unwrap();
    }
    let private = |to: String, e: P| {
        pb::client_to_server_message::Message::PrivateEvent(pb::PrivateEventFrontToPusher {
            space_name: "s".into(),
            receiver_user_id: to,
            space_event: Some(pb::PrivateSpaceEvent { event: Some(e) }),
        })
    };
    // Bob is no admin: his kick goes nowhere, his mute is a request.
    bob.send(private(alice.space_user_id(), P::KickOffUser(pb::KickOffUserPrivateMessage {}))).await.unwrap();
    bob.send(private(alice.space_user_id(), P::MuteAudio(pb::MuteAudioPrivateMessage { force: true }))).await.unwrap();
    let first = ia
        .expect(WAIT, |m| match private_event(m) {
            Some((_, P::KickOffUser(_))) => Some("kick"),
            Some((_, P::MuteAudio(a))) => Some(if a.force { "forced" } else { "asked" }),
            _ => None,
        })
        .await
        .unwrap();
    assert_eq!(first, "asked");
    // Alice is: both reach Bob, the mute forced.
    alice.send(private(bob.space_user_id(), P::MuteAudio(pb::MuteAudioPrivateMessage { force: false }))).await.unwrap();
    alice.send(private(bob.space_user_id(), P::KickOffUser(pb::KickOffUserPrivateMessage {}))).await.unwrap();
    let mute =
        ib.expect(WAIT, |m| matches!(private_event(m), Some((_, P::MuteAudio(a))) if a.force).then_some(())).await;
    assert!(mute.is_ok());
    let kick = ib.expect(WAIT, |m| matches!(private_event(m), Some((_, P::KickOffUser(_)))).then_some(())).await;
    assert!(kick.is_ok());
}

/// The moderator tag of a meeting room (livekitRoomAdminTag of the WAM) gives its holders the admin's rights in that
/// room's space: a mute forced, a removal relayed (#6858).
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn the_meeting_room_tag_moderates_the_meeting() {
    use pb::private_space_event::Event as P;
    let dir = std::env::temp_dir().join(format!("wa-rust-moderator-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    let wam = r#"{"version":"1.0.0","mapUrl":"./t.tmj","entities":{},"entityCollections":[],
        "areas":[{"id":"a1","name":"","x":0,"y":0,"width":32,"height":32,"visible":true,"properties":[
        {"id":"p1","type":"livekitRoomProperty","roomName":"Board","livekitRoomAdminTag":"chair"}]}]}"#;
    std::fs::write(dir.join("maps/m.wam"), wam).unwrap();
    let (server, _) = start_with(&[("SECRET_KEY", "test"), ("STORAGE_DIRECTORY", dir.to_str().unwrap())]).await;
    let room = "http://play.test/~/maps/m.wam";
    let space = wa_core::wam::slugify_jitsi_room_name("Board", room);
    let token = |tag: &str| {
        Some(wa_server::jwt::create(
            "test",
            wa_server::jwt::Claims {
                identifier: format!("{tag}@test"),
                tags: Some(vec![tag.into()]),
                ..Default::default()
            },
        ))
    };
    let connect = |name: &str, token: Option<String>, x: i32| {
        Bot::connect(Options {
            server: server.clone(),
            room_url: room.into(),
            name: name.into(),
            x,
            y: 100,
            viewport: SCREEN,
            availability: 1,
            token,
            tab_id: None,
            connection_id: None,
        })
    };
    let (mut chair, sc) = connect("Chair", token("chair"), 100).await.unwrap();
    let (mut bob, sb) = connect("Bob", token("other"), 3000).await.unwrap();
    let (mut ic, mut ib) = (Inbox::spawn(sc), Inbox::spawn(sb));
    for (bot, inbox) in [(&mut chair, &mut ic), (&mut bob, &mut ib)] {
        for name in [space.as_str(), "elsewhere"] {
            let q = bot.join_space(name, &[]).await.unwrap();
            inbox.expect(WAIT, answer_to(q)).await.unwrap();
        }
    }
    let private = |space: &str, to: String, e: P| {
        pb::client_to_server_message::Message::PrivateEvent(pb::PrivateEventFrontToPusher {
            space_name: space.into(),
            receiver_user_id: to,
            space_event: Some(pb::PrivateSpaceEvent { event: Some(e) }),
        })
    };
    let mute = |force| P::MuteAudio(pb::MuteAudioPrivateMessage { force });
    // Outside its meeting room, the tag is nobody's moderator: a request.
    chair.send(private("elsewhere", bob.space_user_id(), mute(true))).await.unwrap();
    let outside = ib.expect(WAIT, |m| match private_event(m) {
        Some((_, P::MuteAudio(a))) => Some(a.force),
        _ => None,
    });
    assert!(!outside.await.unwrap());
    // In it: the mute is forced and the removal reaches Bob.
    chair.send(private(&space, bob.space_user_id(), mute(false))).await.unwrap();
    chair.send(private(&space, bob.space_user_id(), P::KickOffUser(pb::KickOffUserPrivateMessage {}))).await.unwrap();
    let forced =
        ib.expect(WAIT, |m| matches!(private_event(m), Some((_, P::MuteAudio(a))) if a.force).then_some(())).await;
    assert!(forced.is_ok());
    let kick = ib.expect(WAIT, |m| matches!(private_event(m), Some((_, P::KickOffUser(_)))).then_some(())).await;
    assert!(kick.is_ok());
}

/// A copied area gets its own copy of the file its original uploaded (files are named after the property id), and the
/// creation comes back with the stored properties and modifyServerData (a8fad3e5a).
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_copied_area_gets_its_own_uploaded_file() {
    use pb::edit_map_message::Message as E;
    let dir = std::env::temp_dir().join(format!("wa-rust-copy-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("maps")).unwrap();
    std::fs::create_dir_all(dir.join("private/files")).unwrap();
    let wam = r#"{"version":"1.0.0","mapUrl":"./t.tmj","areas":[],"entities":{},"entityCollections":[]}"#;
    std::fs::write(dir.join("maps/c.wam"), wam).unwrap();
    std::fs::write(dir.join("private/files/report-orig.pdf"), "pdf").unwrap();
    let (server, _) = start_with(&[
        ("SECRET_KEY", "test"),
        ("STORAGE_DIRECTORY", dir.to_str().unwrap()),
        ("ENABLE_MAP_EDITOR", "true"),
    ])
    .await;
    let (mut alice, mut ia) = bot(&server, "http://play.test/~/maps/c.wam", "Alice", 100, 100).await;
    let file = |id: &str| {
        wa_server::wire::json_to(&serde_json::json!({"id": id, "type": "openFile", "name": "report.pdf",
            "link": "http://maps.test/private/files/report-orig.pdf", "newTab": true, "hideButtonLabel": true}))
    };
    let area = pb::CreateAreaMessage {
        id: "copy".into(),
        x: 0,
        y: 0,
        width: 32,
        height: 32,
        name: String::new(),
        properties: vec![file("copied"), file("orig")],
        modify_server_data: None,
    };
    alice.send(edit("cmd-copy", E::CreateAreaMessage(area))).await.unwrap();
    let echo = ia
        .expect(WAIT, |m| {
            edit_echo(m).filter(|c| c.id == "cmd-copy").and_then(|c| {
                match c.edit_map_message.as_ref()?.message.as_ref()? {
                    E::CreateAreaMessage(a) => Some(a.clone()),
                    _ => None,
                }
            })
        })
        .await
        .unwrap();
    assert_eq!(echo.modify_server_data, Some(true));
    let links: Vec<String> = echo
        .properties
        .iter()
        .map(|p| wa_server::wire::json_from(p)["link"].as_str().unwrap_or_default().to_owned())
        .collect();
    assert_eq!(
        links,
        ["http://maps.test/private/files/report-copied.pdf", "http://maps.test/private/files/report-orig.pdf"]
    );
    assert_eq!(std::fs::read(dir.join("private/files/report-copied.pdf")).unwrap(), b"pdf");
}

/// A Synapse that answers the admin's calls and keeps them, as "METHOD path [body]".
async fn fake_synapse() -> (String, std::sync::Arc<parking_lot::Mutex<Vec<String>>>) {
    use axum::extract::{OriginalUri, Request};
    let calls = std::sync::Arc::new(parking_lot::Mutex::new(Vec::new()));
    let log = calls.clone();
    let app = axum::Router::new().fallback(move |OriginalUri(uri): OriginalUri, req: Request| {
        let log = log.clone();
        async move {
            let method = req.method().clone();
            let body = axum::body::to_bytes(req.into_body(), 1 << 20).await.unwrap_or_default();
            let path = uri.path().to_owned();
            log.lock().push(format!("{method} {path} {}", String::from_utf8_lossy(&body)));
            let (status, answer) = match (method.as_str(), path.as_str()) {
                ("POST", "/_matrix/client/r0/login") => (200, serde_json::json!({"access_token": "admin-token"})),
                (_, p) if p.starts_with("/_matrix/client/r0/directory/room/") => {
                    (404, serde_json::json!({"errcode": "M_NOT_FOUND"}))
                }
                ("POST", "/_matrix/client/r0/createRoom") if body.windows(16).any(|w| w == b"creation_content") => {
                    (200, serde_json::json!({"room_id": "!folder:d"}))
                }
                ("POST", "/_matrix/client/r0/createRoom") => (200, serde_json::json!({"room_id": "!area:d"})),
                ("GET", p) if p.ends_with("/m.room.power_levels") => {
                    (200, serde_json::json!({"users": {"@admin:d": 100}}))
                }
                ("GET", p) if p.ends_with("/members") => (
                    200,
                    serde_json::json!({"chunk": [
                    {"state_key": "@admin:d", "content": {"membership": "join"}},
                    {"state_key": "@gone:d", "content": {"membership": "invite"}}]}),
                ),
                _ => (200, serde_json::json!({})),
            };
            (axum::http::StatusCode::from_u16(status).unwrap(), axum::Json(answer))
        }
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await });
    (url, calls)
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn area_chat_rooms_are_made_in_synapse_and_players_go_in_and_out() {
    use pb::client_to_server_message::Message as M;
    let (synapse, calls) = fake_synapse().await;
    let vars = [
        ("SECRET_KEY", "test"),
        ("MATRIX_API_URI", synapse.as_str()),
        ("MATRIX_ADMIN_USER", "admin"),
        ("MATRIX_ADMIN_PASSWORD", "p"),
        ("MATRIX_DOMAIN", "d"),
        ("MAP_STORAGE_API_TOKEN", "ms"),
    ];
    let server = start_with(&vars).await.0;
    let http = reqwest::Client::new();
    let property = serde_json::json!({"id": "p1", "type": "matrixRoomPropertyData", "shouldOpenAutomatically": true,
        "displayName": "Lobby", "resourceUrl": format!("{server}/roomArea"), "serverData": {}});

    // map-storage creates the room, with its token only.
    assert_eq!(http.post(format!("{server}/roomArea")).json(&property).send().await.unwrap().status(), 401);
    let r = http.post(format!("{server}/roomArea")).header("authorization", "ms").json(&property).send().await.unwrap();
    assert_eq!(r.status(), 201);
    let created: serde_json::Value = r.json().await.unwrap();
    assert_eq!(created["serverData"]["matrixRoomId"], "!area:d");
    let mut renamed = created.clone();
    renamed["displayName"] = "Hall".into();
    let r = http.patch(format!("{server}/roomArea")).header("authorization", "ms").json(&renamed).send().await.unwrap();
    assert_eq!(r.status(), 200);
    let seen = calls.lock().join("\n");
    assert!(seen.contains("POST /_synapse/admin/v1/users/@admin:d/override_ratelimit"), "{seen}");
    assert!(seen.contains("PUT /_matrix/client/r0/rooms/!folder:d/state/m.space.child/!area:d"), "{seen}");
    assert!(seen.contains("PUT /_matrix/client/r0/rooms/!area:d/state/m.room.name {\"name\":\"Hall\"}"), "{seen}");
    assert_eq!(seen.matches("/login").count(), 1, "one login for every call: {seen}");

    // An admin of the world walks in: invited and moderator; leaving and closing kick them.
    let admin_token = wa_server::jwt::create(
        "test",
        wa_server::jwt::Claims { identifier: "a@test".into(), tags: Some(vec!["admin".into()]), ..Default::default() },
    );
    let (mut alice, stream) = Bot::connect(Options {
        server: server.clone(),
        room_url: "http://play.test/_/global/maps.test/e2e.json".into(),
        name: "Alice".into(),
        x: 100,
        y: 100,
        viewport: SCREEN,
        availability: 1,
        token: Some(admin_token),
        tab_id: None,
        connection_id: None,
    })
    .await
    .unwrap();
    let mut ia = Inbox::spawn(stream);
    let q = alice
        .query(pb::query_message::Query::EnterChatRoomAreaQuery(pb::EnterChatRoomAreaQuery {
            room_id: "!area:d".into(),
        }))
        .await
        .unwrap();
    // Without a chat id yet: refused.
    let refused = ia.expect(WAIT, answer_to(q)).await.unwrap();
    assert!(
        matches!(refused, pb::answer_message::Answer::Error(ref e) if e.message.contains("try again later")),
        "{refused:?}"
    );
    alice
        .send(M::UpdateChatIdMessage(pb::UpdateChatIdMessage { email: "a@test".into(), chat_id: "@a:d".into() }))
        .await
        .unwrap();
    let q = alice
        .query(pb::query_message::Query::EnterChatRoomAreaQuery(pb::EnterChatRoomAreaQuery {
            room_id: "!area:d".into(),
        }))
        .await
        .unwrap();
    let answer = ia.expect(WAIT, answer_to(q)).await.unwrap();
    assert!(matches!(answer, pb::answer_message::Answer::EnterChatRoomAreaAnswer(_)));
    let seen = calls.lock().join("\n");
    assert!(seen.contains("POST /_matrix/client/r0/rooms/!area:d/invite {\"user_id\":\"@a:d\"}"), "{seen}");
    assert!(seen.contains("\"@a:d\":50"), "{seen}");
    alice.send(M::LeaveChatRoomAreaMessage(pb::LeaveChatRoomAreaMessage { room_id: "!area:d".into() })).await.unwrap();
    let kicked = || calls.lock().iter().filter(|c| c.contains("/kick") && c.contains("@a:d")).count();
    let deadline = std::time::Instant::now() + WAIT;
    while kicked() == 0 && std::time::Instant::now() < deadline {
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    assert_eq!(kicked(), 1);

    // Deleting the property: the room emptied of those not joined, then of the admin.
    let r =
        http.delete(format!("{server}/roomArea")).header("authorization", "ms").json(&renamed).send().await.unwrap();
    assert_eq!(r.status(), 204);
    let seen = calls.lock().join("\n");
    assert!(seen.contains("\"user_id\":\"@gone:d\""), "{seen}");
    assert!(seen.contains("kick {\"reason\":\"kick\",\"user_id\":\"@admin:d\"}"), "{seen}");
}
