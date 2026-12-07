use axum::extract::{RawQuery, State};
use axum::http::{StatusCode, header};
use axum::response::{IntoResponse, Response};
use serde_json::Value;

use crate::AppState;
use crate::front::query_pairs;
use crate::jwt;

use super::{check_access_token, redirect};

const PROFILE_IMAGE_FALLBACK: &str = "/static/images/konclui/icon-192x192.png";

fn escape_profile_html(value: &str) -> String {
    let mut escaped = String::with_capacity(value.len());
    for character in value.chars() {
        match character {
            '&' => escaped.push_str("&amp;"),
            '<' => escaped.push_str("&lt;"),
            '>' => escaped.push_str("&gt;"),
            '"' => escaped.push_str("&quot;"),
            '\'' => escaped.push_str("&#39;"),
            character => escaped.push(character),
        }
    }
    escaped
}

/// `/profile-callback?token&playUri`: on to the admin's profile screen (OPID_PROFILE_SCREEN_PROVIDER), or to
/// `/profile` without an admin, once the provider still accepts the token. The values go unencoded, as the pusher
/// sends them.
pub(super) async fn profile_callback(State(state): State<AppState>, RawQuery(q): RawQuery) -> Response {
    let pairs = query_pairs(q.as_deref());
    let get = |k: &str| pairs.iter().find(|(n, _)| n == k).map(|(_, v)| v.clone());
    let (Some(token), Some(play_uri)) = (get("token"), get("playUri")) else {
        return (StatusCode::BAD_REQUEST, "token and playUri are required").into_response();
    };
    let failed =
        || (StatusCode::INTERNAL_SERVER_ERROR, "Token cannot be checked on OpenID connect provider").into_response();
    let Some(access_token) = jwt::verify(&state.config.secret_key, &token).ok().and_then(|c| c.access_token) else {
        return failed();
    };
    if check_access_token(&state, &access_token).await.is_none() {
        return failed();
    }
    let screen = match &state.admin {
        Some(_) => match state.config.raw.get("OPID_PROFILE_SCREEN_PROVIDER").filter(|p| !p.is_empty()) {
            Some(p) => p.clone(),
            None => return (StatusCode::INTERNAL_SERVER_ERROR, "No admin backoffice set!").into_response(),
        },
        None => "/profile".to_owned(),
    };
    redirect(&format!("{screen}?accessToken={access_token}&playUri={play_uri}"), &[])
}

pub(super) fn profile_image_url(value: Option<&str>) -> String {
    let Some(value) = value.map(str::trim).filter(|value| !value.is_empty()) else {
        return PROFILE_IMAGE_FALLBACK.to_owned();
    };
    if value.starts_with('/') && !value.starts_with("//") {
        return value.to_owned();
    }
    let Ok(url) = reqwest::Url::parse(value) else {
        return PROFILE_IMAGE_FALLBACK.to_owned();
    };
    if matches!(url.scheme(), "http" | "https") && url.host_str().is_some() {
        url.to_string()
    } else {
        PROFILE_IMAGE_FALLBACK.to_owned()
    }
}

pub(super) fn profile_html(issuer: &str, info: &Value) -> String {
    let field = |label: &str, value: Option<String>| {
        value.map(|value| {
            format!(
                r#"<p style="margin: 0;font-size: 12px;">{label}</p><p style="margin: 0 0 5px 0;font-weight: bold;">{}</p>"#,
                escape_profile_html(&value)
            )
        })
    };
    let tags = info["tags"].as_array().map(|tags| tags.iter().filter_map(Value::as_str).collect::<Vec<_>>().join(", "));
    let lines: Vec<String> = [
        field("Your email or application id:", info["email"].as_str().map(str::to_owned)),
        field("Your name:", info["name"].as_str().map(str::to_owned)),
        field("Your access right:", tags),
    ]
    .into_iter()
    .flatten()
    .collect();
    let body = if lines.is_empty() {
        r#"<p style="margin: 0;">No information about your profile provided 😱</p>"#.to_owned()
    } else {
        lines.concat()
    };
    let picture = escape_profile_html(&profile_image_url(info["profile"].as_str()));
    let domain = escape_profile_html(issuer);
    format!(
        r#"<!DOCTYPE html><html><head><style>*{{font-family: Roboto, monospace;}} body{{text-align: center;}} section{{margin: 20px;}}</style></head>
<body><div class="container"><section><img src="{picture}"></section>
<section>Profile validated by domain: <span style="font-weight: bold">{domain}</span></section><section>{body}</section></div></body></html>"#
    )
}

pub(super) async fn profile(State(state): State<AppState>, RawQuery(q): RawQuery) -> Response {
    let pairs = query_pairs(q.as_deref());
    let Some(access_token) = pairs.iter().find(|(name, _)| name == "accessToken").map(|(_, value)| value.clone())
    else {
        return (StatusCode::BAD_REQUEST, "accessToken is required").into_response();
    };
    let Some(info) = check_access_token(&state, &access_token).await else {
        return (StatusCode::INTERNAL_SERVER_ERROR, "Token cannot be checked on OpenID connect provider")
            .into_response();
    };
    let issuer = state.oidc.as_ref().map_or("", |oidc| oidc.issuer.as_str());
    ([(header::CONTENT_TYPE, "text/html")], profile_html(issuer, &info)).into_response()
}
