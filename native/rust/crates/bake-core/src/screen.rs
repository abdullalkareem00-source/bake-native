//! Shared fail-closed launch screen & baked frame resolver (`bake-core::screen`).
//!
//! In BakeNative, the native host (Swift / Kotlin / Rust GPUI) acts as the server and decides
//! which `explicit` screen and structured `params` to open. This module resolves `(explicit, manifest)`
//! in O(1) with zero storage I/O before Hermes boots:
//!
//! 1. Target = `explicit` (if non-empty), else `manifest.defaultScreen`.
//! 2. Look up `target` in `manifest.screens`:
//!    - Unknown screen -> terminal `manifest.notFound` (`__notFound`) if declared, else fail-closed
//!      (`screen: None`, `frame_rel_path: None`, `error: Some(UnknownScreen)`).
//!    - Known screen with `"baked": false` -> intentional dynamic opt-out (`screen: Some(target)`,
//!      `frame_rel_path: None`, `error: None`), so the host boots Hermes directly without error.
//!    - Known baked screen -> validates safe relative `.baked` path and returns `frame_rel_path`.
//! 3. Parameters are allowed ONLY when an explicit screen was requested (`allow_params = true`,
//!    filtered by `screens[name].params` when declared). Never forwarded on cold launch or `notFound`.
//! 4. **Fail-closed guarantee:** Whenever `error` is `Some(_)`, both `screen` and `frame_rel_path`
//!    are ALWAYS `None` — an unknown or invalid screen name never leaks into Hermes (`__bnScreen`).

/// Reserved screen identifier injected into Hermes when terminal `notFound` is selected.
pub const NOT_FOUND_SCREEN: &str = "__notFound";

/// Reason a baked frame path was withheld fail-closed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ScreenResolveError {
    InvalidManifest,
    UnknownScreen(String),
    InvalidFramePath(String),
    NoFrameDeclared,
    InactiveGroup(String),
}

/// Per-screen manifest entry (`file`, `baked`, optional `group`, optional `params` & `search` allowlists).
#[derive(Debug, Clone, PartialEq, Eq)]
struct ManifestScreenEntry {
    name: String,
    baked: bool,
    group: Option<String>,
    file: Option<String>,
    params: Option<Vec<String>>,
    search: Option<Vec<String>>,
}

/// Result of resolving launch screen + active group + baked frame relative path from `manifest.json`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResolvedScreen {
    /// Active screen/route pattern to inject into Hermes (`globalThis.__bnScreen`), or `None` when fail-closed.
    /// When terminal `notFound` is selected, this is `Some("__notFound")`.
    pub screen: Option<String>,
    /// Active screen group to inject into Hermes (`globalThis.__bnScreenGroup`), or `None` when no groups exist.
    pub group: Option<String>,
    /// Safe relative path to the `.baked` file inside the bundle directory
    /// (e.g. `"frames/main.baked"`, `"frames/thread__param_id.baked"`, `"frames/__notFound.baked"`), or `None`
    /// when the screen opted out (`bake: false`) or failed closed.
    pub frame_rel_path: Option<String>,
    /// True ONLY when an explicit screen/path matched an allowed route (never on cold launch or `notFound`).
    pub allow_params: bool,
    /// Declared path `$param` (or legacy `bakedParam`) allowlist for the resolved route.
    pub allowed_params: Option<Vec<String>>,
    /// Declared query `defaultSearch` allowlist for the resolved route.
    pub allowed_search: Option<Vec<String>>,
    /// Dynamic `$param` segments extracted from the matched path (e.g. `[("id", "42")]` for `"/thread/$id"`).
    pub path_params: Vec<(String, String)>,
    /// Non-`None` when resolution failed closed (`None` for both baked screens and intentional `bake: false`).
    pub error: Option<ScreenResolveError>,
}

/// Validates a URL/filename-safe launch screen ID matching `^[a-z0-9][a-z0-9_-]*$`.
pub fn is_valid_screen_id(s: &str) -> bool {
    let bytes = s.as_bytes();
    if bytes.is_empty() {
        return false;
    }
    if !matches!(bytes[0], b'a'..=b'z' | b'0'..=b'9') {
        return false;
    }
    bytes[1..]
        .iter()
        .all(|&b| matches!(b, b'a'..=b'z' | b'0'..=b'9' | b'_' | b'-'))
}

/// Validates that a relative `.baked` path stays inside the bundle directory.
pub fn is_safe_frame_rel_path(path: &str) -> bool {
    if path.is_empty()
        || path.starts_with('/')
        || path.contains('\\')
        || path.contains(':')
        || path.contains('\0')
        || !path.ends_with(".baked")
    {
        return false;
    }
    for seg in path.split('/') {
        if seg.is_empty() || seg == "." || seg == ".." {
            return false;
        }
    }
    true
}

fn normalize_opt(s: Option<&str>) -> Option<&str> {
    s.map(str::trim).filter(|v| !v.is_empty())
}

/// Split an incoming explicit screen/path string into safe segments (`"/thread/42"` -> `["thread", "42"]`).
/// Returns `None` on empty, control chars, backslashes, `.` / `..`, or empty middle segments.
fn split_request_path(raw: &str) -> Option<Vec<&str>> {
    let trimmed = raw.trim();
    if trimmed.is_empty()
        || trimmed.contains('\\')
        || trimmed.contains('\0')
        || trimmed.bytes().any(|b| b < 0x20)
    {
        return None;
    }
    if trimmed == "/" {
        return Some(Vec::new());
    }
    let mut inner = trimmed;
    if let Some(rest) = inner.strip_prefix('/') {
        inner = rest;
    }
    if let Some(rest) = inner.strip_suffix('/') {
        inner = rest;
    }
    if inner.is_empty() {
        return Some(Vec::new());
    }
    let mut segs = Vec::new();
    for seg in inner.split('/') {
        if seg.is_empty() || seg == "." || seg == ".." {
            return None;
        }
        segs.push(seg);
    }
    Some(segs)
}

fn split_pattern_key(key: &str) -> Vec<&str> {
    let inner = key.trim_matches('/');
    if inner.is_empty() {
        return Vec::new();
    }
    inner.split('/').collect()
}

struct PatternMatch {
    static_count: usize,
    static_mask: Vec<u8>,
    params: Vec<(String, String)>,
}

fn match_pattern(pattern_key: &str, req_segs: &[&str]) -> Option<PatternMatch> {
    let pat_segs = split_pattern_key(pattern_key);
    if pat_segs.len() != req_segs.len() {
        return None;
    }
    let mut static_count = 0usize;
    let mut static_mask = Vec::with_capacity(pat_segs.len());
    let mut params = Vec::new();
    for (p, r) in pat_segs.iter().zip(req_segs.iter()) {
        if let Some(p_name) = p.strip_prefix('$') {
            if p_name.is_empty() {
                return None;
            }
            params.push((p_name.to_string(), (*r).to_string()));
            static_mask.push(0);
        } else if *p == *r {
            static_count += 1;
            static_mask.push(1);
        } else {
            return None;
        }
    }
    Some(PatternMatch {
        static_count,
        static_mask,
        params,
    })
}

fn is_more_specific(a: &PatternMatch, b: &PatternMatch) -> bool {
    if a.static_count != b.static_count {
        return a.static_count > b.static_count;
    }
    for (x, y) in a.static_mask.iter().zip(b.static_mask.iter()) {
        if x != y {
            return x > y;
        }
    }
    false
}

/// Filter launch parameters according to `ResolvedScreen.allow_params` and `allowed_params`.
pub fn filter_screen_params(
    params: &[(String, String)],
    allow_params: bool,
    allowed_params: Option<&[String]>,
) -> Vec<(String, String)> {
    if !allow_params || params.is_empty() {
        return Vec::new();
    }
    match allowed_params {
        Some(allowlist) => params
            .iter()
            .filter(|(k, _)| allowlist.iter().any(|a| a == k))
            .cloned()
            .collect(),
        None => params.to_vec(),
    }
}

/// Build the unified, collision-free Frame-0 parameter list from `ResolvedScreen` and raw query params:
/// - Extracted path `$param`s -> `("params.<k>", v)`
/// - Allowlisted query params (`allowed_search`, or legacy `allowed_params` when `allowed_search` is absent)
///   -> `("search.<k>", v)` AND legacy `("<k>", v)` for `bakedParam(k)` compatibility.
/// Never leaks params on cold launch or `notFound` (`allow_params == false`).
pub fn build_frame_params(
    resolved: &ResolvedScreen,
    raw_query_params: &[(String, String)],
) -> Vec<(String, String)> {
    if !resolved.allow_params {
        return Vec::new();
    }
    let mut out: Vec<(String, String)> = Vec::new();
    let mut upsert = |k: String, v: String| {
        if let Some(existing) = out.iter_mut().find(|(ek, _)| *ek == k) {
            existing.1 = v;
        } else {
            out.push((k, v));
        }
    };

    // 1. Path `$param` segments (`route.params.*`)
    for (k, v) in &resolved.path_params {
        upsert(format!("params.{k}"), v.clone());
    }

    // 2. Query parameters (`route.search.*` + legacy unprefixed key for `bakedParam`)
    if !raw_query_params.is_empty() {
        let query_allow = resolved
            .allowed_search
            .as_deref()
            .or_else(|| {
                if resolved.path_params.is_empty() {
                    resolved.allowed_params.as_deref()
                } else {
                    Some(&[])
                }
            });
        for (k, v) in raw_query_params {
            let allowed = match query_allow {
                Some(list) => list.iter().any(|a| a == k),
                None => true,
            };
            if allowed {
                upsert(format!("search.{k}"), v.clone());
                upsert(k.clone(), v.clone());
            }
        }
    }

    out
}

/// Parse structured launch screen parameters from a flat JSON object (`{"title":"Kyoto","imageUrl":"..."}`).
/// Non-string scalars are stringified; invalid JSON fails closed to an empty list.
pub fn parse_screen_params_json(input: &str) -> Vec<(String, String)> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }
    parse_flat_json_params(trimmed).unwrap_or_default()
}

/// Serialize key-value screen parameters into a JSON object string for `globalThis.__bnScreenParams`.
pub fn params_to_json(params: &[(String, String)]) -> String {
    let mut out = String::from("{");
    for (idx, (k, v)) in params.iter().enumerate() {
        if idx > 0 {
            out.push(',');
        }
        push_json_string(&mut out, k);
        out.push(':');
        push_json_string(&mut out, v);
    }
    out.push('}');
    out
}

fn push_json_string(out: &mut String, s: &str) {
    out.push('"');
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\u{0008}' => out.push_str("\\b"),
            '\u{000C}' => out.push_str("\\f"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => {
                out.push_str(&format!("\\u{:04x}", c as u32));
            }
            c => out.push(c),
        }
    }
    out.push('"');
}

fn fail_closed(err: ScreenResolveError, group: Option<String>) -> ResolvedScreen {
    ResolvedScreen {
        screen: None,
        group,
        frame_rel_path: None,
        allow_params: false,
        allowed_params: None,
        allowed_search: None,
        path_params: Vec::new(),
        error: Some(err),
    }
}

fn finalize_screen_entry(
    entry: &ManifestScreenEntry,
    active_group: Option<String>,
    allow_params: bool,
    path_params: Vec<(String, String)>,
) -> ResolvedScreen {
    if !entry.baked {
        return ResolvedScreen {
            screen: Some(entry.name.clone()),
            group: active_group,
            frame_rel_path: None,
            allow_params,
            allowed_params: entry.params.clone(),
            allowed_search: entry.search.clone(),
            path_params,
            error: None,
        };
    }
    let Some(file) = entry.file.as_deref() else {
        return fail_closed(ScreenResolveError::NoFrameDeclared, active_group);
    };
    if !is_safe_frame_rel_path(file) {
        return fail_closed(ScreenResolveError::InvalidFramePath(file.to_string()), active_group);
    }
    ResolvedScreen {
        screen: Some(entry.name.clone()),
        group: active_group,
        frame_rel_path: Some(file.to_string()),
        allow_params,
        allowed_params: entry.params.clone(),
        allowed_search: entry.search.clone(),
        path_params,
        error: None,
    }
}

fn resolve_not_found_or_error(
    not_found_file: Option<&str>,
    active_group: Option<String>,
    err: ScreenResolveError,
) -> ResolvedScreen {
    if let Some(file) = not_found_file {
        if !is_safe_frame_rel_path(file) {
            return fail_closed(ScreenResolveError::InvalidFramePath(file.to_string()), active_group);
        }
        return ResolvedScreen {
            screen: Some(NOT_FOUND_SCREEN.to_string()),
            group: active_group,
            frame_rel_path: Some(file.to_string()),
            allow_params: false,
            allowed_params: None,
            allowed_search: None,
            path_params: Vec::new(),
            error: None,
        };
    }
    fail_closed(err, active_group)
}

/// Resolve launch screen/route, active group, extracted `$param`s, and safe relative `.baked` path fail-closed.
pub fn resolve_screen(
    explicit: Option<&str>,
    saved_group: Option<&str>,
    manifest_json: Option<&str>,
) -> ResolvedScreen {
    let explicit = normalize_opt(explicit);
    let saved_group = normalize_opt(saved_group);

    let Some(json) = manifest_json else {
        if let Some(cand) = explicit {
            return fail_closed(ScreenResolveError::UnknownScreen(cand.to_string()), None);
        }
        return ResolvedScreen {
            screen: None,
            group: None,
            frame_rel_path: Some("frame.baked".to_string()),
            allow_params: false,
            allowed_params: None,
            allowed_search: None,
            path_params: Vec::new(),
            error: None,
        };
    };

    let Ok(manifest) = parse_manifest_screens(json) else {
        return fail_closed(ScreenResolveError::InvalidManifest, None);
    };

    if let Some(screens) = manifest.screens {
        if screens.is_empty() {
            return fail_closed(ScreenResolveError::NoFrameDeclared, None);
        }

        // Determine active group (if `manifest.groups` is declared and non-empty).
        let groups_ref = manifest.groups.as_deref().filter(|g| !g.is_empty());
        let active_group: Option<String> = if let Some(groups) = groups_ref {
            if let Some(sg) = saved_group {
                if groups.iter().any(|(name, _)| name == sg) {
                    Some(sg.to_string())
                } else if let Some(dg) = manifest
                    .default_group
                    .as_deref()
                    .filter(|d| groups.iter().any(|(name, _)| name == d))
                {
                    Some(dg.to_string())
                } else {
                    Some(groups[0].0.clone())
                }
            } else if let Some(dg) = manifest
                .default_group
                .as_deref()
                .filter(|d| groups.iter().any(|(name, _)| name == d))
            {
                Some(dg.to_string())
            } else {
                Some(groups[0].0.clone())
            }
        } else {
            None
        };

        // Explicit screen/path (deep link / host screen override / CLI `--screen`):
        if let Some(exp) = explicit {
            let Some(req_segs) = split_request_path(exp) else {
                return resolve_not_found_or_error(
                    manifest.not_found_file.as_deref(),
                    active_group,
                    ScreenResolveError::UnknownScreen(exp.to_string()),
                );
            };
            let mut best: Option<(&ManifestScreenEntry, PatternMatch)> = None;
            for entry in &screens {
                if let Some(m) = match_pattern(&entry.name, &req_segs) {
                    if best.as_ref().is_none_or(|(_, prev)| is_more_specific(&m, prev)) {
                        best = Some((entry, m));
                    }
                }
            }
            let Some((entry, matched)) = best else {
                return resolve_not_found_or_error(
                    manifest.not_found_file.as_deref(),
                    active_group,
                    ScreenResolveError::UnknownScreen(exp.to_string()),
                );
            };
            // Group authorization: public routes (`group: None`) are always allowed; grouped
            // routes are allowed ONLY when they belong to `active_group`.
            if let Some(ref entry_group) = entry.group {
                if active_group.as_deref() != Some(entry_group.as_str()) {
                    return resolve_not_found_or_error(
                        manifest.not_found_file.as_deref(),
                        active_group,
                        ScreenResolveError::InactiveGroup(exp.to_string()),
                    );
                }
            }
            return finalize_screen_entry(entry, active_group, true, matched.params);
        }

        // Cold launch (no explicit screen): use active group's default route when groups exist.
        if let (Some(groups), Some(ag)) = (groups_ref, &active_group) {
            if let Some((_, group_default)) = groups.iter().find(|(name, _)| name == ag) {
                if let Some(entry) = screens.iter().find(|e| e.name == *group_default) {
                    if entry.group.is_none() || entry.group.as_deref() == Some(ag.as_str()) {
                        return finalize_screen_entry(entry, active_group, false, Vec::new());
                    }
                }
            }
            return resolve_not_found_or_error(
                manifest.not_found_file.as_deref(),
                active_group,
                ScreenResolveError::NoFrameDeclared,
            );
        }

        // Non-grouped cold launch: `defaultScreen` or first declared screen.
        let target = manifest
            .default_screen
            .as_deref()
            .unwrap_or(screens[0].name.as_str());
        let Some(entry) = screens.iter().find(|e| e.name == target) else {
            return resolve_not_found_or_error(
                manifest.not_found_file.as_deref(),
                active_group,
                ScreenResolveError::UnknownScreen(target.to_string()),
            );
        };
        return finalize_screen_entry(entry, active_group, false, Vec::new());
    }

    // Legacy / single-screen manifest without a `screens` object.
    if let Some(cand) = explicit {
        if manifest.default_screen.as_deref() == Some(cand) {
            if let FrameField::ObjectFile(ref file) = manifest.frame {
                if is_safe_frame_rel_path(file) {
                    return ResolvedScreen {
                        screen: Some(cand.to_string()),
                        group: None,
                        frame_rel_path: Some(file.clone()),
                        allow_params: true,
                        allowed_params: None,
                        allowed_search: None,
                        path_params: Vec::new(),
                        error: None,
                    };
                }
                return fail_closed(ScreenResolveError::InvalidFramePath(file.clone()), None);
            }
            return fail_closed(ScreenResolveError::NoFrameDeclared, None);
        }
        return fail_closed(ScreenResolveError::UnknownScreen(cand.to_string()), None);
    }

    match manifest.frame {
        FrameField::ObjectFile(file) => {
            if is_safe_frame_rel_path(&file) {
                ResolvedScreen {
                    screen: manifest.default_screen,
                    group: None,
                    frame_rel_path: Some(file),
                    allow_params: false,
                    allowed_params: None,
                    allowed_search: None,
                    path_params: Vec::new(),
                    error: None,
                }
            } else {
                fail_closed(ScreenResolveError::InvalidFramePath(file), None)
            }
        }
        FrameField::Null | FrameField::ObjectNoFile => {
            fail_closed(ScreenResolveError::NoFrameDeclared, None)
        }
        FrameField::Absent => ResolvedScreen {
            screen: manifest.default_screen,
            group: None,
            frame_rel_path: Some("frame.baked".to_string()),
            allow_params: false,
            allowed_params: None,
            allowed_search: None,
            path_params: Vec::new(),
            error: None,
        },
    }
}

// ---------------------------------------------------------------------------
// Minimal zero-dependency RFC 8259 JSON parser for manifest.json screen fields
// ---------------------------------------------------------------------------

enum FrameField {
    Absent,
    Null,
    ObjectNoFile,
    ObjectFile(String),
}

struct ManifestScreens {
    default_screen: Option<String>,
    default_group: Option<String>,
    groups: Option<Vec<(String, String)>>,
    not_found_file: Option<String>,
    screens: Option<Vec<ManifestScreenEntry>>,
    frame: FrameField,
}

struct JsonParser<'a> {
    bytes: &'a [u8],
    pos: usize,
}

impl<'a> JsonParser<'a> {
    fn new(input: &'a str) -> Self {
        Self {
            bytes: input.as_bytes(),
            pos: 0,
        }
    }

    fn skip_ws(&mut self) {
        while self.pos < self.bytes.len() {
            match self.bytes[self.pos] {
                b' ' | b'\t' | b'\r' | b'\n' => self.pos += 1,
                _ => break,
            }
        }
    }

    fn peek(&mut self) -> Option<u8> {
        self.skip_ws();
        self.bytes.get(self.pos).copied()
    }

    fn expect(&mut self, ch: u8) -> Result<(), ()> {
        self.skip_ws();
        if self.bytes.get(self.pos) == Some(&ch) {
            self.pos += 1;
            Ok(())
        } else {
            Err(())
        }
    }

    fn parse_string(&mut self) -> Result<String, ()> {
        self.expect(b'"')?;
        let mut out = String::new();
        while self.pos < self.bytes.len() {
            let b = self.bytes[self.pos];
            self.pos += 1;
            match b {
                b'"' => return Ok(out),
                b'\\' => {
                    if self.pos >= self.bytes.len() {
                        return Err(());
                    }
                    let esc = self.bytes[self.pos];
                    self.pos += 1;
                    match esc {
                        b'"' => out.push('"'),
                        b'\\' => out.push('\\'),
                        b'/' => out.push('/'),
                        b'b' => out.push('\u{0008}'),
                        b'f' => out.push('\u{000C}'),
                        b'n' => out.push('\n'),
                        b'r' => out.push('\r'),
                        b't' => out.push('\t'),
                        b'u' => {
                            let code = self.parse_hex4()?;
                            if (0xD800..=0xDBFF).contains(&code) {
                                if self.bytes.get(self.pos..self.pos + 2) != Some(b"\\u") {
                                    return Err(());
                                }
                                self.pos += 2;
                                let low = self.parse_hex4()?;
                                if !(0xDC00..=0xDFFF).contains(&low) {
                                    return Err(());
                                }
                                let cp = 0x10000
                                    + (((code as u32 - 0xD800) << 10) | (low as u32 - 0xDC00));
                                out.push(char::from_u32(cp).ok_or(())?);
                            } else {
                                out.push(char::from_u32(code as u32).ok_or(())?);
                            }
                        }
                        _ => return Err(()),
                    }
                }
                c if c < 0x20 => return Err(()),
                c => {
                    let start = self.pos - 1;
                    if c < 0x80 {
                        out.push(c as char);
                    } else {
                        let s = std::str::from_utf8(&self.bytes[start..]).map_err(|_| ())?;
                        let ch = s.chars().next().ok_or(())?;
                        self.pos = start + ch.len_utf8();
                        out.push(ch);
                    }
                }
            }
        }
        Err(())
    }

    fn parse_hex4(&mut self) -> Result<u16, ()> {
        if self.pos + 4 > self.bytes.len() {
            return Err(());
        }
        let mut val: u16 = 0;
        for _ in 0..4 {
            let b = self.bytes[self.pos];
            self.pos += 1;
            let digit = match b {
                b'0'..=b'9' => (b - b'0') as u16,
                b'a'..=b'f' => (b - b'a' + 10) as u16,
                b'A'..=b'F' => (b - b'A' + 10) as u16,
                _ => return Err(()),
            };
            val = (val << 4) | digit;
        }
        Ok(val)
    }

    fn parse_bool(&mut self) -> Result<bool, ()> {
        match self.peek() {
            Some(b't') => {
                self.expect_bytes(b"true")?;
                Ok(true)
            }
            Some(b'f') => {
                self.expect_bytes(b"false")?;
                Ok(false)
            }
            _ => Err(()),
        }
    }

    fn parse_string_array(&mut self) -> Result<Vec<String>, ()> {
        self.expect(b'[')?;
        let mut list = Vec::new();
        if self.peek() == Some(b']') {
            self.pos += 1;
            return Ok(list);
        }
        loop {
            list.push(self.parse_string()?);
            match self.peek() {
                Some(b',') => self.pos += 1,
                Some(b']') => {
                    self.pos += 1;
                    return Ok(list);
                }
                _ => return Err(()),
            }
        }
    }

    fn skip_value(&mut self) -> Result<(), ()> {
        match self.peek() {
            Some(b'"') => {
                self.parse_string()?;
                Ok(())
            }
            Some(b'{') => self.skip_object(),
            Some(b'[') => self.skip_array(),
            Some(b't') => self.expect_bytes(b"true"),
            Some(b'f') => self.expect_bytes(b"false"),
            Some(b'n') => self.expect_bytes(b"null"),
            Some(b'-' | b'0'..=b'9') => self.skip_number(),
            _ => Err(()),
        }
    }

    fn skip_object(&mut self) -> Result<(), ()> {
        self.expect(b'{')?;
        if self.peek() == Some(b'}') {
            self.pos += 1;
            return Ok(());
        }
        loop {
            self.parse_string()?;
            self.expect(b':')?;
            self.skip_value()?;
            match self.peek() {
                Some(b',') => self.pos += 1,
                Some(b'}') => {
                    self.pos += 1;
                    return Ok(());
                }
                _ => return Err(()),
            }
        }
    }

    fn skip_array(&mut self) -> Result<(), ()> {
        self.expect(b'[')?;
        if self.peek() == Some(b']') {
            self.pos += 1;
            return Ok(());
        }
        loop {
            self.skip_value()?;
            match self.peek() {
                Some(b',') => self.pos += 1,
                Some(b']') => {
                    self.pos += 1;
                    return Ok(());
                }
                _ => return Err(()),
            }
        }
    }

    fn expect_bytes(&mut self, lit: &[u8]) -> Result<(), ()> {
        self.skip_ws();
        if self.bytes.get(self.pos..self.pos + lit.len()) == Some(lit) {
            self.pos += lit.len();
            Ok(())
        } else {
            Err(())
        }
    }

    fn skip_number(&mut self) -> Result<(), ()> {
        self.skip_ws();
        if self.bytes.get(self.pos) == Some(&b'-') {
            self.pos += 1;
        }
        let start = self.pos;
        match self.bytes.get(self.pos) {
            Some(b'0') => self.pos += 1,
            Some(b'1'..=b'9') => {
                self.pos += 1;
                while matches!(self.bytes.get(self.pos), Some(b'0'..=b'9')) {
                    self.pos += 1;
                }
            }
            _ => return Err(()),
        }
        if self.pos == start {
            return Err(());
        }
        if self.bytes.get(self.pos) == Some(&b'.') {
            self.pos += 1;
            let frac_start = self.pos;
            while matches!(self.bytes.get(self.pos), Some(b'0'..=b'9')) {
                self.pos += 1;
            }
            if self.pos == frac_start {
                return Err(());
            }
        }
        if matches!(self.bytes.get(self.pos), Some(b'e' | b'E')) {
            self.pos += 1;
            if matches!(self.bytes.get(self.pos), Some(b'+' | b'-')) {
                self.pos += 1;
            }
            let exp_start = self.pos;
            while matches!(self.bytes.get(self.pos), Some(b'0'..=b'9')) {
                self.pos += 1;
            }
            if self.pos == exp_start {
                return Err(());
            }
        }
        Ok(())
    }

    fn parse_object_file_field(&mut self) -> Result<Option<String>, ()> {
        self.expect(b'{')?;
        let mut file = None;
        if self.peek() == Some(b'}') {
            self.pos += 1;
            return Ok(None);
        }
        loop {
            let key = self.parse_string()?;
            self.expect(b':')?;
            if key == "file" && self.peek() == Some(b'"') {
                file = Some(self.parse_string()?);
            } else {
                self.skip_value()?;
            }
            match self.peek() {
                Some(b',') => self.pos += 1,
                Some(b'}') => {
                    self.pos += 1;
                    return Ok(file);
                }
                _ => return Err(()),
            }
        }
    }

    fn parse_screen_entry(&mut self, name: String) -> Result<ManifestScreenEntry, ()> {
        self.expect(b'{')?;
        let mut baked = true;
        let mut group = None;
        let mut file = None;
        let mut params = None;
        let mut search = None;
        if self.peek() == Some(b'}') {
            self.pos += 1;
            return Ok(ManifestScreenEntry { name, baked, group, file, params, search });
        }
        loop {
            let field = self.parse_string()?;
            self.expect(b':')?;
            match field.as_str() {
                "baked" => baked = self.parse_bool()?,
                "group" => {
                    if self.peek() == Some(b'"') {
                        group = Some(self.parse_string()?);
                    } else if self.peek() == Some(b'n') {
                        self.expect_bytes(b"null")?;
                    } else {
                        return Err(());
                    }
                }
                "file" => {
                    if self.peek() == Some(b'"') {
                        file = Some(self.parse_string()?);
                    } else {
                        self.skip_value()?;
                    }
                }
                "params" => {
                    if self.peek() == Some(b'[') {
                        params = Some(self.parse_string_array()?);
                    } else if self.peek() == Some(b'n') {
                        self.expect_bytes(b"null")?;
                    } else {
                        return Err(());
                    }
                }
                "search" => {
                    if self.peek() == Some(b'[') {
                        search = Some(self.parse_string_array()?);
                    } else if self.peek() == Some(b'n') {
                        self.expect_bytes(b"null")?;
                    } else {
                        return Err(());
                    }
                }
                _ => self.skip_value()?,
            }
            match self.peek() {
                Some(b',') => self.pos += 1,
                Some(b'}') => {
                    self.pos += 1;
                    return Ok(ManifestScreenEntry { name, baked, group, file, params, search });
                }
                _ => return Err(()),
            }
        }
    }

    fn parse_groups_map(&mut self) -> Result<Vec<(String, String)>, ()> {
        self.expect(b'{')?;
        let mut groups = Vec::new();
        if self.peek() == Some(b'}') {
            self.pos += 1;
            return Ok(groups);
        }
        loop {
            let group_name = self.parse_string()?;
            self.expect(b':')?;
            self.expect(b'{')?;
            let mut default_screen = None;
            if self.peek() != Some(b'}') {
                loop {
                    let field = self.parse_string()?;
                    self.expect(b':')?;
                    if field == "default" && self.peek() == Some(b'"') {
                        default_screen = Some(self.parse_string()?);
                    } else {
                        self.skip_value()?;
                    }
                    match self.peek() {
                        Some(b',') => self.pos += 1,
                        Some(b'}') => {
                            self.pos += 1;
                            break;
                        }
                        _ => return Err(()),
                    }
                }
            } else {
                self.pos += 1;
            }
            let Some(def) = default_screen else {
                return Err(());
            };
            groups.push((group_name, def));
            match self.peek() {
                Some(b',') => self.pos += 1,
                Some(b'}') => {
                    self.pos += 1;
                    return Ok(groups);
                }
                _ => return Err(()),
            }
        }
    }

    fn parse_screens_map(&mut self) -> Result<Vec<ManifestScreenEntry>, ()> {
        self.expect(b'{')?;
        let mut entries = Vec::new();
        if self.peek() == Some(b'}') {
            self.pos += 1;
            return Ok(entries);
        }
        loop {
            let screen_name = self.parse_string()?;
            self.expect(b':')?;
            let entry = if self.peek() == Some(b'{') {
                self.parse_screen_entry(screen_name)?
            } else {
                self.skip_value()?;
                ManifestScreenEntry {
                    name: screen_name,
                    baked: true,
                    group: None,
                    file: None,
                    params: None,
                    search: None,
                }
            };
            entries.push(entry);
            match self.peek() {
                Some(b',') => self.pos += 1,
                Some(b'}') => {
                    self.pos += 1;
                    return Ok(entries);
                }
                _ => return Err(()),
            }
        }
    }

    fn parse_scalar_as_string(&mut self) -> Result<Option<String>, ()> {
        let Some(b) = self.peek() else {
            return Err(());
        };
        match b {
            b'"' => Ok(Some(self.parse_string()?)),
            b't' => {
                self.expect_bytes(b"true")?;
                Ok(Some("true".to_string()))
            }
            b'f' => {
                self.expect_bytes(b"false")?;
                Ok(Some("false".to_string()))
            }
            b'n' => {
                self.expect_bytes(b"null")?;
                Ok(None)
            }
            b'-' | b'0'..=b'9' => {
                let start = self.pos;
                self.skip_number()?;
                let raw = std::str::from_utf8(&self.bytes[start..self.pos]).map_err(|_| ())?;
                Ok(Some(raw.to_string()))
            }
            _ => {
                self.skip_value()?;
                Ok(None)
            }
        }
    }
}

fn parse_flat_json_params(input: &str) -> Result<Vec<(String, String)>, ()> {
    let mut p = JsonParser::new(input);
    p.expect(b'{')?;
    let mut out: Vec<(String, String)> = Vec::new();
    if p.peek() == Some(b'}') {
        p.pos += 1;
        p.skip_ws();
        return if p.pos == p.bytes.len() { Ok(out) } else { Err(()) };
    }
    loop {
        let key = p.parse_string()?;
        p.expect(b':')?;
        let val = p.parse_scalar_as_string()?;
        if let Some(v) = val {
            if !key.is_empty() {
                if let Some(existing) = out.iter_mut().find(|(ek, _)| ek == &key) {
                    existing.1 = v;
                } else {
                    out.push((key, v));
                }
            }
        }
        match p.peek() {
            Some(b',') => p.pos += 1,
            Some(b'}') => {
                p.pos += 1;
                break;
            }
            _ => return Err(()),
        }
    }
    p.skip_ws();
    if p.pos != p.bytes.len() {
        return Err(());
    }
    Ok(out)
}

fn parse_manifest_screens(input: &str) -> Result<ManifestScreens, ()> {
    let mut p = JsonParser::new(input);
    p.expect(b'{')?;
    let mut default_screen = None;
    let mut default_group = None;
    let mut groups = None;
    let mut not_found_file = None;
    let mut screens = None;
    let mut frame = FrameField::Absent;

    if p.peek() == Some(b'}') {
        p.pos += 1;
        p.skip_ws();
        if p.pos != p.bytes.len() {
            return Err(());
        }
        return Ok(ManifestScreens {
            default_screen,
            default_group,
            groups,
            not_found_file,
            screens,
            frame,
        });
    }

    loop {
        let key = p.parse_string()?;
        p.expect(b':')?;
        match key.as_str() {
            "defaultScreen" => {
                if p.peek() == Some(b'"') {
                    default_screen = Some(p.parse_string()?);
                } else {
                    p.skip_value()?;
                }
            }
            "defaultGroup" => {
                if p.peek() == Some(b'"') {
                    default_group = Some(p.parse_string()?);
                } else if p.peek() == Some(b'n') {
                    p.expect_bytes(b"null")?;
                } else {
                    return Err(());
                }
            }
            "groups" => {
                if p.peek() == Some(b'{') {
                    groups = Some(p.parse_groups_map()?);
                } else if p.peek() == Some(b'n') {
                    p.expect_bytes(b"null")?;
                } else {
                    return Err(());
                }
            }
            "notFound" => match p.peek() {
                Some(b'{') => {
                    not_found_file = p.parse_object_file_field()?;
                }
                Some(b'n') => {
                    p.expect_bytes(b"null")?;
                }
                _ => return Err(()),
            },
            "screens" => {
                if p.peek() == Some(b'{') {
                    screens = Some(p.parse_screens_map()?);
                } else if p.peek() == Some(b'n') {
                    p.expect_bytes(b"null")?;
                } else {
                    return Err(());
                }
            }
            "frame" => match p.peek() {
                Some(b'{') => {
                    frame = match p.parse_object_file_field()? {
                        Some(f) => FrameField::ObjectFile(f),
                        None => FrameField::ObjectNoFile,
                    };
                }
                Some(b'n') => {
                    p.expect_bytes(b"null")?;
                    frame = FrameField::Null;
                }
                _ => p.skip_value()?,
            },
            _ => p.skip_value()?,
        }
        match p.peek() {
            Some(b',') => p.pos += 1,
            Some(b'}') => {
                p.pos += 1;
                break;
            }
            _ => return Err(()),
        }
    }

    p.skip_ws();
    if p.pos != p.bytes.len() {
        return Err(());
    }

    Ok(ManifestScreens {
        default_screen,
        default_group,
        groups,
        not_found_file,
        screens,
        frame,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE_MANIFEST: &str = r#"{
      "target": "ios",
      "hostProtocol": 4,
      "defaultScreen": "login",
      "frame": { "file": "frame.baked", "format": "baked" },
      "notFound": { "file": "frames/__notFound.baked", "format": "baked" },
      "screens": {
        "login": { "file": "frames/login.baked", "format": "baked" },
        "main": { "file": "frames/main.baked", "format": "baked" },
        "photo": {
          "file": "frames/photo.baked",
          "format": "baked",
          "params": ["caption", "imageUrl", "title"]
        },
        "live": { "baked": false }
      }
    }"#;

    const GROUPED_MANIFEST: &str = r#"{
      "target": "ios",
      "hostProtocol": 4,
      "defaultScreen": "login",
      "defaultGroup": "guest",
      "groups": {
        "guest": { "default": "login" },
        "auth": { "default": "main" },
        "live": { "default": "telemetry" }
      },
      "notFound": { "file": "frames/__notFound.baked", "format": "baked" },
      "screens": {
        "photo": {
          "file": "frames/photo.baked",
          "format": "baked",
          "params": ["caption", "imageUrl", "title"]
        },
        "login": { "file": "frames/login.baked", "group": "guest", "format": "baked" },
        "main": { "file": "frames/main.baked", "group": "auth", "format": "baked" },
        "settings": { "file": "frames/settings.baked", "group": "auth", "format": "baked" },
        "telemetry": { "baked": false, "group": "live" }
      }
    }"#;

    #[test]
    fn resolves_default_explicit_unbaked_and_not_found() {
        let r0 = resolve_screen(None, None, Some(SAMPLE_MANIFEST));
        assert_eq!(r0.screen.as_deref(), Some("login"));
        assert_eq!(r0.group, None);
        assert_eq!(r0.frame_rel_path.as_deref(), Some("frames/login.baked"));
        assert!(!r0.allow_params);
        assert_eq!(r0.error, None);

        let r1 = resolve_screen(Some("main"), None, Some(SAMPLE_MANIFEST));
        assert_eq!(r1.screen.as_deref(), Some("main"));
        assert_eq!(r1.frame_rel_path.as_deref(), Some("frames/main.baked"));
        assert!(r1.allow_params);
        assert_eq!(r1.error, None);

        let r2 = resolve_screen(Some("photo"), None, Some(SAMPLE_MANIFEST));
        assert_eq!(r2.screen.as_deref(), Some("photo"));
        assert_eq!(r2.frame_rel_path.as_deref(), Some("frames/photo.baked"));
        assert!(r2.allow_params);
        assert_eq!(
            r2.allowed_params.as_deref(),
            Some(&["caption".to_string(), "imageUrl".to_string(), "title".to_string()][..])
        );

        let r_dyn = resolve_screen(Some("live"), None, Some(SAMPLE_MANIFEST));
        assert_eq!(r_dyn.screen.as_deref(), Some("live"));
        assert_eq!(r_dyn.frame_rel_path, None);
        assert!(r_dyn.allow_params);
        assert_eq!(r_dyn.error, None);

        let r_nf = resolve_screen(Some("does-not-exist"), None, Some(SAMPLE_MANIFEST));
        assert_eq!(r_nf.screen.as_deref(), Some(NOT_FOUND_SCREEN));
        assert_eq!(r_nf.frame_rel_path.as_deref(), Some("frames/__notFound.baked"));
        assert!(!r_nf.allow_params);
        assert_eq!(r_nf.error, None);
    }

    #[test]
    fn resolves_groups_cold_launch_and_authorizes_deep_links() {
        // Default group ("guest") cold launch -> login
        let g0 = resolve_screen(None, None, Some(GROUPED_MANIFEST));
        assert_eq!(g0.screen.as_deref(), Some("login"));
        assert_eq!(g0.group.as_deref(), Some("guest"));
        assert_eq!(g0.frame_rel_path.as_deref(), Some("frames/login.baked"));
        assert!(!g0.allow_params);
        assert_eq!(g0.error, None);

        // Saved group ("auth") cold launch -> main
        let g1 = resolve_screen(None, Some("auth"), Some(GROUPED_MANIFEST));
        assert_eq!(g1.screen.as_deref(), Some("main"));
        assert_eq!(g1.group.as_deref(), Some("auth"));
        assert_eq!(g1.frame_rel_path.as_deref(), Some("frames/main.baked"));
        assert!(!g1.allow_params);

        // Deep link to auth-only "settings" while in "guest" -> terminal __notFound (404, no params)
        let denied = resolve_screen(Some("settings"), Some("guest"), Some(GROUPED_MANIFEST));
        assert_eq!(denied.screen.as_deref(), Some(NOT_FOUND_SCREEN));
        assert_eq!(denied.group.as_deref(), Some("guest"));
        assert_eq!(denied.frame_rel_path.as_deref(), Some("frames/__notFound.baked"));
        assert!(!denied.allow_params);
        assert_eq!(denied.error, None);

        // Deep link to auth-only "settings" while in "auth" -> allowed
        let allowed = resolve_screen(Some("settings"), Some("auth"), Some(GROUPED_MANIFEST));
        assert_eq!(allowed.screen.as_deref(), Some("settings"));
        assert_eq!(allowed.group.as_deref(), Some("auth"));
        assert_eq!(allowed.frame_rel_path.as_deref(), Some("frames/settings.baked"));
        assert!(allowed.allow_params);

        // Public top-level "photo" is accessible from any active group
        let pub_guest = resolve_screen(Some("photo"), Some("guest"), Some(GROUPED_MANIFEST));
        assert_eq!(pub_guest.screen.as_deref(), Some("photo"));
        assert_eq!(pub_guest.group.as_deref(), Some("guest"));
        assert!(pub_guest.allow_params);

        // Stale saved group falls back safely to defaultGroup ("guest" -> "login")
        let stale = resolve_screen(None, Some("removed-group"), Some(GROUPED_MANIFEST));
        assert_eq!(stale.screen.as_deref(), Some("login"));
        assert_eq!(stale.group.as_deref(), Some("guest"));

        // Group `bake: false` ("live") -> telemetry with frame_rel_path = None, error = None
        let dyn_grp = resolve_screen(None, Some("live"), Some(GROUPED_MANIFEST));
        assert_eq!(dyn_grp.screen.as_deref(), Some("telemetry"));
        assert_eq!(dyn_grp.group.as_deref(), Some("live"));
        assert_eq!(dyn_grp.frame_rel_path, None);
        assert_eq!(dyn_grp.error, None);
    }

    #[test]
    fn fail_closed_never_leaks_unknown_screen_inactive_group_or_unsafe_path() {
        let no_nf = r#"{
          "defaultScreen": "login",
          "defaultGroup": "guest",
          "groups": { "guest": { "default": "login" }, "auth": { "default": "main" } },
          "screens": {
            "login": { "file": "frames/login.baked", "group": "guest" },
            "main": { "file": "frames/main.baked", "group": "auth" }
          }
        }"#;
        let r_unk = resolve_screen(Some("ghost"), None, Some(no_nf));
        assert_eq!(r_unk.screen, None);
        assert_eq!(r_unk.frame_rel_path, None);
        assert_eq!(r_unk.error, Some(ScreenResolveError::UnknownScreen("ghost".to_string())));

        // Inactive group without `notFound` fails closed without leaking `"main"`!
        let r_inact = resolve_screen(Some("main"), Some("guest"), Some(no_nf));
        assert_eq!(r_inact.screen, None);
        assert_eq!(r_inact.group.as_deref(), Some("guest"));
        assert_eq!(r_inact.frame_rel_path, None);
        assert_eq!(r_inact.error, Some(ScreenResolveError::InactiveGroup("main".to_string())));

        let traversal = r#"{
          "defaultScreen": "login",
          "screens": { "login": { "file": "../escape.baked" } }
        }"#;
        let r_trav = resolve_screen(None, None, Some(traversal));
        assert_eq!(r_trav.screen, None);
        assert_eq!(r_trav.frame_rel_path, None);
        assert_eq!(
            r_trav.error,
            Some(ScreenResolveError::InvalidFramePath("../escape.baked".to_string()))
        );
    }

    #[test]
    fn matches_path_patterns_extracts_dollar_params_and_separates_search() {
        let manifest = r#"{
          "defaultScreen": "/login",
          "defaultGroup": "guest",
          "groups": {
            "guest": { "default": "/login" },
            "auth": { "default": "/main" }
          },
          "notFound": { "file": "frames/__notFound.baked" },
          "screens": {
            "/login": { "file": "frames/login.baked", "group": "guest" },
            "/main": { "file": "frames/main.baked", "group": "auth" },
            "/thread/$id": {
              "file": "frames/thread__param_id.baked",
              "params": ["id"],
              "search": ["id", "tab"]
            },
            "/thread/new": {
              "file": "frames/thread__new.baked"
            }
          }
        }"#;

        // Exact static `/thread/new` beats parameterized `/thread/$id`
        let exact = resolve_screen(Some("/thread/new"), Some("guest"), Some(manifest));
        assert_eq!(exact.screen.as_deref(), Some("/thread/new"));
        assert_eq!(exact.frame_rel_path.as_deref(), Some("frames/thread__new.baked"));
        assert!(exact.path_params.is_empty());

        // Dynamic `/thread/42` (with or without leading `/`) matches `/thread/$id` and extracts `id=42`
        let dyn_r = resolve_screen(Some("/thread/42"), Some("guest"), Some(manifest));
        assert_eq!(dyn_r.screen.as_deref(), Some("/thread/$id"));
        assert_eq!(dyn_r.frame_rel_path.as_deref(), Some("frames/thread__param_id.baked"));
        assert_eq!(dyn_r.path_params, vec![("id".to_string(), "42".to_string())]);
        assert!(dyn_r.allow_params);

        // Path `params.id` ("42") and query `search.id` ("filter-all") stay 100% separate!
        let query = vec![
            ("id".to_string(), "filter-all".to_string()),
            ("tab".to_string(), "files".to_string()),
            ("blocked".to_string(), "leak".to_string()),
        ];
        let merged = build_frame_params(&dyn_r, &query);
        assert!(merged.contains(&("params.id".to_string(), "42".to_string())));
        assert!(merged.contains(&("search.id".to_string(), "filter-all".to_string())));
        assert!(merged.contains(&("search.tab".to_string(), "files".to_string())));
        assert!(!merged.iter().any(|(k, _)| k.contains("blocked")));

        // Leading-slash normalization: `"login"` matches `"/login"`
        let norm = resolve_screen(Some("login"), Some("guest"), Some(manifest));
        assert_eq!(norm.screen.as_deref(), Some("/login"));
    }
}
