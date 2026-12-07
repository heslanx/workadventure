use serde_json::Value;

pub(super) fn redact_diagnostic(input: &str) -> String {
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
    use super::redact_diagnostic;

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
}
