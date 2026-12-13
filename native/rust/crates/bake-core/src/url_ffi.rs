//! WHATWG URL and `application/x-www-form-urlencoded` FFI backed by `servo/rust-url` (`url` crate).
//!
//! Consumed internally by `native/jsi/bake_jsi.cpp` so Signal Engine runtimes expose native
//! `URL` and `URLSearchParams` with full WHATWG compliance including UTS #46 IDNA / Punycode.

use std::ptr;
use std::slice;
use url::{form_urlencoded, Url};

pub struct BakeUrl {
    inner: Url,
}

pub const PART_HREF: u32 = 0;
pub const PART_ORIGIN: u32 = 1;
pub const PART_PROTOCOL: u32 = 2;
pub const PART_USERNAME: u32 = 3;
pub const PART_PASSWORD: u32 = 4;
pub const PART_HOST: u32 = 5;
pub const PART_HOSTNAME: u32 = 6;
pub const PART_PORT: u32 = 7;
pub const PART_PATHNAME: u32 = 8;
pub const PART_SEARCH: u32 = 9;
pub const PART_HASH: u32 = 10;

fn slice_to_str<'a>(ptr: *const u8, len: usize) -> &'a str {
    if ptr.is_null() || len == 0 {
        return "";
    }
    let bytes = unsafe { slice::from_raw_parts(ptr, len) };
    std::str::from_utf8(bytes).unwrap_or("")
}

fn write_out(src: &[u8], out_buf: *mut u8, out_cap: usize) -> usize {
    if !out_buf.is_null() && out_cap > 0 && !src.is_empty() {
        let n = src.len().min(out_cap);
        unsafe {
            ptr::copy_nonoverlapping(src.as_ptr(), out_buf, n);
        }
    }
    src.len()
}

fn is_special_scheme(scheme: &str) -> bool {
    matches!(scheme, "http" | "https" | "ws" | "wss" | "ftp" | "file")
}

/// Parses `input` (optionally resolved against `base` when `has_base != 0`).
/// Returns an owned `BakeUrl*` or null on invalid URL.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn bake_url_parse(
    input: *const u8,
    input_len: usize,
    base: *const u8,
    base_len: usize,
    has_base: u8,
) -> *mut BakeUrl {
    let input_str = slice_to_str(input, input_len);
    let parsed = if has_base != 0 {
        let base_str = slice_to_str(base, base_len);
        match Url::parse(base_str) {
            Ok(base_url) => base_url.join(input_str),
            Err(e) => Err(e),
        }
    } else {
        Url::parse(input_str)
    };
    match parsed {
        Ok(inner) => Box::into_raw(Box::new(BakeUrl { inner })),
        Err(_) => ptr::null_mut(),
    }
}

/// Frees a `BakeUrl*` created by `bake_url_parse`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn bake_url_free(url: *mut BakeUrl) {
    if !url.is_null() {
        drop(Box::from_raw(url));
    }
}

/// Reads a URL component (`PART_*`) into `out_buf` and returns its full UTF-8 byte length.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn bake_url_get(
    url: *const BakeUrl,
    part: u32,
    out_buf: *mut u8,
    out_cap: usize,
) -> usize {
    if url.is_null() {
        return 0;
    }
    let u = &(*url).inner;
    match part {
        PART_HREF => write_out(u.as_str().as_bytes(), out_buf, out_cap),
        PART_ORIGIN => {
            let s = u.origin().ascii_serialization();
            write_out(s.as_bytes(), out_buf, out_cap)
        }
        PART_PROTOCOL => {
            let mut s = String::with_capacity(u.scheme().len() + 1);
            s.push_str(u.scheme());
            s.push(':');
            write_out(s.as_bytes(), out_buf, out_cap)
        }
        PART_USERNAME => write_out(u.username().as_bytes(), out_buf, out_cap),
        PART_PASSWORD => write_out(u.password().unwrap_or("").as_bytes(), out_buf, out_cap),
        PART_HOST => {
            let Some(host) = u.host_str() else {
                return 0;
            };
            if let Some(port) = u.port() {
                let s = format!("{host}:{port}");
                write_out(s.as_bytes(), out_buf, out_cap)
            } else {
                write_out(host.as_bytes(), out_buf, out_cap)
            }
        }
        PART_HOSTNAME => write_out(u.host_str().unwrap_or("").as_bytes(), out_buf, out_cap),
        PART_PORT => {
            if let Some(port) = u.port() {
                let s = port.to_string();
                write_out(s.as_bytes(), out_buf, out_cap)
            } else {
                0
            }
        }
        PART_PATHNAME => write_out(u.path().as_bytes(), out_buf, out_cap),
        PART_SEARCH => match u.query() {
            Some(q) if !q.is_empty() => {
                let mut s = String::with_capacity(q.len() + 1);
                s.push('?');
                s.push_str(q);
                write_out(s.as_bytes(), out_buf, out_cap)
            }
            _ => 0,
        },
        PART_HASH => match u.fragment() {
            Some(f) if !f.is_empty() => {
                let mut s = String::with_capacity(f.len() + 1);
                s.push('#');
                s.push_str(f);
                write_out(s.as_bytes(), out_buf, out_cap)
            }
            _ => 0,
        },
        _ => 0,
    }
}

/// Mutates a URL component (`PART_*`). Returns 1 on success, 0 on failure (used by `href` setter
/// to throw `TypeError`; other WHATWG setters silently ignore invalid values).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn bake_url_set(
    url: *mut BakeUrl,
    part: u32,
    val: *const u8,
    val_len: usize,
) -> u8 {
    if url.is_null() {
        return 0;
    }
    let u = &mut (*url).inner;
    let s = slice_to_str(val, val_len);
    match part {
        PART_HREF => match Url::parse(s) {
            Ok(next) => {
                *u = next;
                1
            }
            Err(_) => 0,
        },
        PART_PROTOCOL => {
            // WHATWG: parse up to first ':' (ignore anything after it).
            let scheme = s.split(':').next().unwrap_or("");
            let _ = u.set_scheme(scheme);
            1
        }
        PART_USERNAME => {
            if !u.cannot_be_a_base() && u.has_host() && u.scheme() != "file" {
                let _ = u.set_username(s);
            }
            1
        }
        PART_PASSWORD => {
            if !u.cannot_be_a_base() && u.has_host() && u.scheme() != "file" {
                let _ = u.set_password(if s.is_empty() { None } else { Some(s) });
            }
            1
        }
        PART_HOST => {
            if u.cannot_be_a_base() {
                return 1;
            }
            let special = is_special_scheme(u.scheme());
            let end = s
                .find(|c| c == '/' || c == '?' || c == '#' || (special && c == '\\'))
                .unwrap_or(s.len());
            let authority = &s[..end];
            // Split host and optional :port, respecting [IPv6] brackets.
            let (host_part, port_part) = if let Some(rest) = authority.strip_prefix('[') {
                if let Some(close) = rest.find(']') {
                    let after = &rest[close + 1..];
                    if let Some(p) = after.strip_prefix(':') {
                        (&authority[..close + 2], Some(p))
                    } else if after.is_empty() {
                        (authority, None)
                    } else {
                        return 1;
                    }
                } else {
                    return 1;
                }
            } else if let Some(colon) = authority.rfind(':') {
                (&authority[..colon], Some(&authority[colon + 1..]))
            } else {
                (authority, None)
            };

            if host_part.is_empty() && special && u.scheme() != "file" {
                return 1;
            }
            let mut next = u.clone();
            let host_ok = if host_part.is_empty() {
                next.set_host(None).is_ok()
            } else {
                next.set_host(Some(host_part)).is_ok()
            };
            if !host_ok {
                return 1;
            }
            if let Some(p_str) = port_part {
                if p_str.is_empty() {
                    let _ = next.set_port(None);
                } else if p_str.bytes().all(|b| b.is_ascii_digit()) {
                    if let Ok(p) = p_str.parse::<u16>() {
                        let _ = next.set_port(Some(p));
                    } else {
                        return 1;
                    }
                } else {
                    return 1;
                }
            }
            *u = next;
            1
        }
        PART_HOSTNAME => {
            if u.cannot_be_a_base() {
                return 1;
            }
            let special = is_special_scheme(u.scheme());
            let host_part = if let Some(rest) = s.strip_prefix('[') {
                if let Some(close) = rest.find(']') {
                    &s[..close + 2]
                } else {
                    return 1;
                }
            } else {
                let end = s
                    .find(|c| c == ':' || c == '/' || c == '?' || c == '#' || (special && c == '\\'))
                    .unwrap_or(s.len());
                &s[..end]
            };
            if host_part.is_empty() && special && u.scheme() != "file" {
                return 1;
            }
            let _ = u.set_host(if host_part.is_empty() {
                None
            } else {
                Some(host_part)
            });
            1
        }
        PART_PORT => {
            if !u.has_host() || u.scheme() == "file" {
                return 1;
            }
            if s.is_empty() {
                let _ = u.set_port(None);
                return 1;
            }
            let digits_end = s
                .bytes()
                .take_while(|b| b.is_ascii_digit())
                .count();
            if digits_end == 0 {
                return 1;
            }
            if let Ok(p) = s[..digits_end].parse::<u16>() {
                let _ = u.set_port(Some(p));
            }
            1
        }
        PART_PATHNAME => {
            if u.cannot_be_a_base() {
                return 1;
            }
            let special = is_special_scheme(u.scheme());
            // Use WHATWG path normalization by rebuilding via a base with the same authority/scheme
            // so `.` / `..` / `\` (for special schemes) and percent-encoding match Chromium & Node.
            let mut candidate = String::with_capacity(s.len() + 1);
            if !s.starts_with('/') && !(special && s.starts_with('\\')) {
                candidate.push('/');
            }
            for ch in s.chars() {
                if ch == '?' {
                    candidate.push_str("%3F");
                } else if ch == '#' {
                    candidate.push_str("%23");
                } else if special && ch == '\\' {
                    candidate.push('/');
                } else {
                    candidate.push(ch);
                }
            }
            let mut probe = u.clone();
            probe.set_query(None);
            probe.set_fragment(None);
            if let Ok(joined) = probe.join(&candidate) {
                u.set_path(joined.path());
            } else {
                u.set_path(s);
            }
            1
        }
        PART_SEARCH => {
            let trimmed = s.strip_prefix('?').unwrap_or(s);
            if trimmed.is_empty() {
                u.set_query(None);
            } else {
                u.set_query(Some(trimmed));
            }
            1
        }
        PART_HASH => {
            let trimmed = s.strip_prefix('#').unwrap_or(s);
            if trimmed.is_empty() {
                u.set_fragment(None);
            } else {
                u.set_fragment(Some(trimmed));
            }
            1
        }
        _ => 0,
    }
}

/// Parses an `application/x-www-form-urlencoded` string into a compact length-prefixed binary
/// buffer: `u32 pair_count`, followed by `pair_count` repetitions of `(u32 key_len, key_bytes, u32 val_len, val_bytes)`.
/// Returns the total byte length required (caller reallocates if `> out_cap`).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn bake_url_form_parse(
    input: *const u8,
    input_len: usize,
    out_buf: *mut u8,
    out_cap: usize,
) -> usize {
    let bytes = if input.is_null() || input_len == 0 {
        &[][..]
    } else {
        let raw = slice::from_raw_parts(input, input_len);
        raw.strip_prefix(b"?").unwrap_or(raw)
    };
    let pairs: Vec<(String, String)> = form_urlencoded::parse(bytes)
        .map(|(k, v)| (k.into_owned(), v.into_owned()))
        .collect();
    let mut total = 4usize;
    for (k, v) in &pairs {
        total += 4 + k.len() + 4 + v.len();
    }
    if !out_buf.is_null() && out_cap >= total {
        let out = slice::from_raw_parts_mut(out_buf, total);
        let mut off = 0usize;
        let count = pairs.len() as u32;
        out[off..off + 4].copy_from_slice(&count.to_le_bytes());
        off += 4;
        for (k, v) in &pairs {
            let kl = k.len() as u32;
            out[off..off + 4].copy_from_slice(&kl.to_le_bytes());
            off += 4;
            out[off..off + k.len()].copy_from_slice(k.as_bytes());
            off += k.len();
            let vl = v.len() as u32;
            out[off..off + 4].copy_from_slice(&vl.to_le_bytes());
            off += 4;
            out[off..off + v.len()].copy_from_slice(v.as_bytes());
            off += v.len();
        }
    }
    total
}

/// Serializes length-prefixed `(key, value)` pairs into a WHATWG `application/x-www-form-urlencoded`
/// string. Returns total UTF-8 byte length.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn bake_url_form_encode(
    buf: *const u8,
    buf_len: usize,
    out_buf: *mut u8,
    out_cap: usize,
) -> usize {
    if buf.is_null() || buf_len < 4 {
        return 0;
    }
    let data = slice::from_raw_parts(buf, buf_len);
    let count = u32::from_le_bytes([data[0], data[1], data[2], data[3]]) as usize;
    let mut off = 4usize;
    let mut ser = form_urlencoded::Serializer::new(String::new());
    for _ in 0..count {
        if off + 4 > data.len() {
            break;
        }
        let kl = u32::from_le_bytes([data[off], data[off + 1], data[off + 2], data[off + 3]]) as usize;
        off += 4;
        if off + kl + 4 > data.len() {
            break;
        }
        let k = std::str::from_utf8(&data[off..off + kl]).unwrap_or("");
        off += kl;
        let vl = u32::from_le_bytes([data[off], data[off + 1], data[off + 2], data[off + 3]]) as usize;
        off += 4;
        if off + vl > data.len() {
            break;
        }
        let v = std::str::from_utf8(&data[off..off + vl]).unwrap_or("");
        off += vl;
        ser.append_pair(k, v);
    }
    let encoded = ser.finish();
    write_out(encoded.as_bytes(), out_buf, out_cap)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn get_str(u: *const BakeUrl, part: u32) -> String {
        let mut buf = vec![0u8; 512];
        let n = unsafe { bake_url_get(u, part, buf.as_mut_ptr(), buf.len()) };
        if n > buf.len() {
            buf.resize(n, 0);
            unsafe { bake_url_get(u, part, buf.as_mut_ptr(), buf.len()) };
        }
        String::from_utf8(buf[..n].to_vec()).unwrap()
    }

    #[test]
    fn parses_standard_idna_and_custom_schemes() {
        unsafe {
            // IDNA / Punycode support (previously failed closed in JS)
            let s = "https://한국.kr/경로?a=1 2#해시";
            let u = bake_url_parse(s.as_ptr(), s.len(), ptr::null(), 0, 0);
            assert!(!u.is_null());
            assert_eq!(get_str(u, PART_HOSTNAME), "xn--3e0b707e.kr");
            assert_eq!(get_str(u, PART_ORIGIN), "https://xn--3e0b707e.kr");
            assert_eq!(get_str(u, PART_SEARCH), "?a=1%202");
            bake_url_free(u);

            // Custom scheme
            let c = "codex-relay://pair?serverUrl=http%3A%2F%2F192.168.1.42%3A9090";
            let u2 = bake_url_parse(c.as_ptr(), c.len(), ptr::null(), 0, 0);
            assert!(!u2.is_null());
            assert_eq!(get_str(u2, PART_PROTOCOL), "codex-relay:");
            assert_eq!(get_str(u2, PART_HOSTNAME), "pair");
            assert_eq!(get_str(u2, PART_ORIGIN), "null");
            bake_url_free(u2);

            // Relative resolution + IPv4 hex normalization
            let rel = "../d?e#f";
            let base = "https://a.b/x/y/z";
            let u3 = bake_url_parse(rel.as_ptr(), rel.len(), base.as_ptr(), base.len(), 1);
            assert!(!u3.is_null());
            assert_eq!(get_str(u3, PART_HREF), "https://a.b/x/d?e#f");
            bake_url_free(u3);
        }
    }

    #[test]
    fn setters_follow_whatwg_rules() {
        unsafe {
            let s = "https://example.com:8080/a/b?k=1#top";
            let u = bake_url_parse(s.as_ptr(), s.len(), ptr::null(), 0, 0);
            assert!(!u.is_null());

            let p = "/x/../y?z#w";
            bake_url_set(u, PART_PATHNAME, p.as_ptr(), p.len());
            assert_eq!(get_str(u, PART_PATHNAME), "/y%3Fz%23w");

            let port = "443";
            bake_url_set(u, PART_PORT, port.as_ptr(), port.len());
            assert_eq!(get_str(u, PART_PORT), "");
            assert_eq!(get_str(u, PART_HOST), "example.com");

            let bad_href = "not a url";
            assert_eq!(bake_url_set(u, PART_HREF, bad_href.as_ptr(), bad_href.len()), 0);
            bake_url_free(u);
        }
    }
}
