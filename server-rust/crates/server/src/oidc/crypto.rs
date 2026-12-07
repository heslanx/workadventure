use axum::http::{HeaderMap, header};
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use sha2::{Digest, Sha256};

pub(super) fn cookie(headers: &HeaderMap, name: &str) -> Option<String> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .filter_map(|c| c.trim().split_once('='))
        .find(|(k, _)| *k == name)
        .map(|(_, v)| percent_decode(v))
}

fn percent_decode(v: &str) -> String {
    form_urlencoded::parse(format!("x={}", v.replace('+', "%2B")).as_bytes())
        .next()
        .map(|(_, v)| v.into_owned())
        .unwrap_or_default()
}

pub(super) fn set_cookie(name: &str, value: &str) -> String {
    let encoded: String = form_urlencoded::byte_serialize(value.as_bytes()).collect();
    format!("{name}={encoded}; Path=/; HttpOnly")
}

pub(super) fn clear_cookie(name: &str) -> String {
    format!("{name}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT")
}

fn cookie_key(secret: &str) -> aws_lc_rs::aead::LessSafeKey {
    let key = Sha256::digest(format!("workadventure oidc cookie:{secret}").as_bytes());
    let key = aws_lc_rs::aead::UnboundKey::new(&aws_lc_rs::aead::AES_256_GCM, &key).expect("a 32-byte key");
    aws_lc_rs::aead::LessSafeKey::new(key)
}

/// `nonce || ciphertext || tag`, base64url.
pub fn seal(secret: &str, plain: &str) -> String {
    let mut nonce = [0u8; 12];
    aws_lc_rs::rand::fill(&mut nonce).expect("system randomness");
    let mut data = plain.as_bytes().to_vec();
    cookie_key(secret)
        .seal_in_place_append_tag(
            aws_lc_rs::aead::Nonce::assume_unique_for_key(nonce),
            aws_lc_rs::aead::Aad::empty(),
            &mut data,
        )
        .expect("sealing");
    URL_SAFE_NO_PAD.encode([nonce.as_slice(), &data].concat())
}

pub(super) fn unseal(secret: &str, sealed: &str) -> Option<String> {
    let raw = URL_SAFE_NO_PAD.decode(sealed).ok()?;
    let (nonce, rest) = raw.split_at_checked(12)?;
    let nonce = aws_lc_rs::aead::Nonce::try_assume_unique_for_key(nonce).ok()?;
    let mut data = rest.to_vec();
    let plain = cookie_key(secret).open_in_place(nonce, aws_lc_rs::aead::Aad::empty(), &mut data).ok()?;
    String::from_utf8(plain.to_vec()).ok()
}

pub(super) fn random_token() -> String {
    URL_SAFE_NO_PAD.encode([uuid::Uuid::new_v4().as_bytes().as_slice(), uuid::Uuid::new_v4().as_bytes()].concat())
}
