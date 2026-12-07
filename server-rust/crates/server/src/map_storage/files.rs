//! Single files: serving (proxyFiles), PUT, PATCH of a WAM, DELETE, move, copy, the map list, the advertised
//! upload URL and the editor's private files.

use axum::extract::{Request, State};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::response::{IntoResponse, Response};

pub(super) use super::mutate::{copy_file, move_file};
pub(super) use super::read::{maps, private_file, private_file_method, upload_endpoint};
use super::{mutate, read, unauthorized};
use crate::AppState;

/// WAMVersionHash (sha256 of libs/map-editor/src/types.ts): only map-storage compares it, to rebuild its cache.
pub(super) const WAM_VERSION_HASH: &str = "b4b9b380a22f5062437bc6888d634fc649ca495fe48148720ed527d9ade0aa12";

/// A URL path, decoded. `+` is a space when serving (proxyFiles), not in the paths PathMapper decodes.
pub(super) fn decode(raw: &str, plus_is_space: bool) -> String {
    let raw = if plus_is_space { raw.replace('+', " ") } else { raw.to_owned() };
    percent_encoding::percent_decode_str(&raw).decode_utf8_lossy().into_owned()
}

pub(super) async fn authorized_rel_path(
    state: &AppState,
    headers: &HeaderMap,
    path: &str,
) -> Result<(), Box<Response>> {
    if let Some(refused) = unauthorized(state, headers).await {
        return Err(Box::new(refused));
    }
    if path.contains("..") {
        return Err(Box::new((StatusCode::BAD_REQUEST, "Invalid path").into_response()));
    }
    Ok(())
}

/// Everything that is not a named route: serving for reads (and for a POST, as Express falls through to the
/// static files), writes by method.
pub(super) async fn any(State(state): State<AppState>, request: Request) -> Response {
    let raw = request.uri().path().to_owned();
    let method = request.method().clone();
    let decoded = decode(&raw, false);
    if decoded == "/private/files" || decoded.starts_with("/private/files/") {
        return private_file_method(State(state), request).await;
    }
    let rest = !matches!(method, Method::GET | Method::HEAD | Method::POST);
    let dir = match super::domain_dir(&state, request.headers(), rest) {
        Some(dir) => dir,
        None => return super::invalid_domain(),
    };
    match method {
        Method::PUT => mutate::put(state, format!("{dir}{}", decode(&raw, false)), request).await,
        Method::PATCH => mutate::patch(state, format!("{dir}{}", decode(&raw, false)), request).await,
        Method::DELETE => mutate::delete(state, format!("{dir}{}", decode(&raw, false)), request.headers()).await,
        // `GET *.wam` has its own route, which keeps `+` (proxyFiles turns it into a space).
        _ => {
            read::serve(&state, &format!("{dir}{}", decode(&raw, !raw.ends_with(".wam"))), &raw, request.headers())
                .await
        }
    }
}
