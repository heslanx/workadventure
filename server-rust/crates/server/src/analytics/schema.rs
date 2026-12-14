//! The JSON Schema subset analytics-catalog.json uses (zod-to-json-schema of the catalog's zod schemas), checked with
//! zod's semantics where they differ: a `date-time` is zod's `.datetime()`, a `maxLength` counts UTF-16 units. A
//! keyword outside the subset fails the catalog's load rather than going unchecked.

use std::collections::BTreeMap;

use serde_json::Value;

#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Schema {
    #[serde(rename = "type")]
    types: Option<Types>,
    #[serde(default)]
    properties: BTreeMap<String, Schema>,
    #[serde(default)]
    required: Vec<String>,
    additional_properties: Option<bool>,
    format: Option<Format>,
    minimum: Option<f64>,
    maximum: Option<f64>,
    exclusive_minimum: Option<f64>,
    max_length: Option<usize>,
    #[serde(rename = "enum")]
    one_of_values: Option<Vec<Value>>,
    #[serde(rename = "const")]
    constant: Option<Value>,
    any_of: Option<Vec<Schema>>,
}

#[derive(serde::Deserialize)]
#[serde(untagged)]
enum Types {
    One(Type),
    Many(Vec<Type>),
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "lowercase")]
enum Type {
    Object,
    String,
    Number,
    Integer,
    Boolean,
    Null,
}

#[derive(serde::Deserialize)]
enum Format {
    #[serde(rename = "date-time")]
    DateTime,
}

impl Type {
    fn of(&self, v: &Value) -> bool {
        match self {
            Type::Object => v.is_object(),
            Type::String => v.is_string(),
            Type::Number => v.is_number(),
            Type::Integer => v.as_f64().is_some_and(|n| n.fract() == 0.0),
            Type::Boolean => v.is_boolean(),
            Type::Null => v.is_null(),
        }
    }
}

/// Numbers compare by value: the client's arrive as floats, the catalog's as integers.
fn same(a: &Value, b: &Value) -> bool {
    match (a.as_f64(), b.as_f64()) {
        (Some(x), Some(y)) => x == y,
        _ => a == b,
    }
}

impl Schema {
    /// The path of the first value that does not match, as the pusher's warning names it.
    pub(super) fn check(&self, v: &Value, path: &str) -> Result<(), String> {
        let fail = || Err(if path.is_empty() { "(properties)".to_owned() } else { path.to_owned() });
        let typed = match &self.types {
            None => true,
            Some(Types::One(t)) => t.of(v),
            Some(Types::Many(ts)) => ts.iter().any(|t| t.of(v)),
        };
        if !typed
            || self.one_of_values.as_ref().is_some_and(|e| !e.iter().any(|x| same(x, v)))
            || self.constant.as_ref().is_some_and(|c| !same(c, v))
            || self.any_of.as_ref().is_some_and(|any| !any.iter().any(|s| s.check(v, path).is_ok()))
        {
            return fail();
        }
        if let Some(n) = v.as_f64() {
            if self.minimum.is_some_and(|m| n < m)
                || self.maximum.is_some_and(|m| n > m)
                || self.exclusive_minimum.is_some_and(|m| n <= m)
            {
                return fail();
            }
        }
        if let Some(s) = v.as_str() {
            if self.max_length.is_some_and(|m| s.encode_utf16().count() > m)
                || (matches!(self.format, Some(Format::DateTime)) && !is_datetime(s))
            {
                return fail();
            }
        }
        if let Some(o) = v.as_object() {
            if let Some(missing) = self.required.iter().find(|k| !o.contains_key(*k)) {
                return Err(join(path, missing));
            }
            for (k, x) in o {
                match self.properties.get(k) {
                    Some(s) => s.check(x, &join(path, k))?,
                    None if self.additional_properties == Some(false) => return Err(join(path, k)),
                    None => {}
                }
            }
        }
        Ok(())
    }
}

fn join(path: &str, key: &str) -> String {
    if path.is_empty() { key.to_owned() } else { format!("{path}.{key}") }
}

/// zod's `.datetime()`: `YYYY-MM-DDTHH:MM:SS[.fraction]Z`, a real calendar date, UTC only.
fn is_datetime(s: &str) -> bool {
    let b = s.as_bytes();
    let digits = |r: std::ops::Range<usize>| b.get(r.clone()).is_some_and(|d| d.iter().all(u8::is_ascii_digit));
    let num = |r: std::ops::Range<usize>| s[r].parse::<u32>().unwrap_or(u32::MAX);
    if b.len() < 20
        || !(digits(0..4) && digits(5..7) && digits(8..10) && digits(11..13) && digits(14..16) && digits(17..19))
        || (b[4], b[7], b[10], b[13], b[16]) != (b'-', b'-', b'T', b':', b':')
        || b[b.len() - 1] != b'Z'
    {
        return false;
    }
    let fraction = &b[19..b.len() - 1];
    if !fraction.is_empty()
        && (fraction[0] != b'.' || fraction.len() < 2 || !fraction[1..].iter().all(u8::is_ascii_digit))
    {
        return false;
    }
    let (year, month, day) = (num(0..4), num(5..7), num(8..10));
    let leap = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    let days = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if leap => 29,
        2 => 28,
        _ => return false,
    };
    (1..=days).contains(&day) && num(11..13) < 24 && num(14..16) < 60 && num(17..19) < 60
}

#[cfg(test)]
mod tests {
    use super::is_datetime;

    #[test]
    fn a_datetime_is_zods() {
        for ok in ["2024-02-29T23:59:59Z", "2026-12-14T10:00:00.123456Z"] {
            assert!(is_datetime(ok), "{ok}");
        }
        for bad in [
            "2023-02-29T00:00:00Z",
            "2026-13-01T00:00:00Z",
            "2026-12-14T24:00:00Z",
            "2026-12-14T10:00:00+01:00",
            "2026-12-14T10:00:00.Z",
            "2026-12-14 10:00:00Z",
            "2026-12-14",
            "２026-12-14T10:00:00Z",
        ] {
            assert!(!is_datetime(bad), "{bad}");
        }
    }
}
