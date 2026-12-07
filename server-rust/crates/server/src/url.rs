/// The host name of an absolute URL, without user info or port.
pub fn host_of(url: &str) -> Option<&str> {
    let (scheme, rest) = url.split_once("://")?;
    if scheme.is_empty() || !scheme.chars().all(|c| c.is_ascii_alphanumeric() || "+-.".contains(c)) {
        return None;
    }
    let authority = rest.split(['/', '?', '#']).next()?;
    let host = authority.rsplit_once('@').map_or(authority, |(_, h)| h);
    let host = if host.starts_with('[') { host.split_inclusive(']').next()? } else { host.split(':').next()? };
    (!host.is_empty()).then_some(host)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_host_from_ipv4_ipv6_userinfo_port_and_paths() {
        assert_eq!(host_of("http://127.0.0.1:8080/path?q=1#frag"), Some("127.0.0.1"));
        assert_eq!(host_of("http://[::1]:8080/path?q=1#frag"), Some("[::1]"));
        assert_eq!(host_of("https://[::1]/"), Some("[::1]"));
        assert_eq!(host_of("http://user:pass@example.com:3000/a/b?x=1#y"), Some("example.com"));
        assert_eq!(host_of("https://example.com?query=1"), Some("example.com"));
        assert_eq!(host_of("https://example.com#frag"), Some("example.com"));
        assert_eq!(host_of("not a url"), None);
        assert_eq!(host_of("://missing-scheme"), None);
        assert_eq!(host_of("http:///empty-host"), None);
    }
}
