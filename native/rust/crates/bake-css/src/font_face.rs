//! `@font-face`: the descriptors of one rule, parsed and checked.
//!
//! Native supports the rule for font files bundled with the app (`bake build` copies, hashes and
//! lists them in the manifest; hosts register them before the first frame). What a native host
//! cannot honour is a build error ([`FontFaceError`], reported by the lint), never a silent
//! difference:
//!
//! - `src`: `url()` of a `.ttf` / `.otf` / `.woff2` file in the app (`format()` hints
//!   `truetype`, `opentype`, `woff2` and their `-variations` forms), and `local()`; remote URLs
//!   (`http:`, `https:`, `//`), `data:` URLs, other formats and `tech()` fail;
//! - `font-family` and `src` are required;
//! - `font-weight` (`auto`, `normal`, `bold`, 1..=1000, or a range), `font-style` (`normal`,
//!   `italic`, `oblique [<angle> [<angle>]]`), `font-stretch` (keywords, percentages, a range),
//!   `unicode-range`, `font-display`; any other descriptor fails (it would be ignored).
//!
//! `font-display` parses and is recorded but has no effect on native: the faces are registered
//! before the first frame (the snapshot frame included), so there is never a fallback period.

use crate::text;

/// One `src` entry.
#[derive(Clone, Debug, PartialEq)]
pub enum FontSource {
    /// A font file of the app, as written (relative to the stylesheet; `bake build` rewrites it
    /// to the bundle's `fonts/<name>-<hash>.<ext>`), with its format.
    Url { url: String, format: FontFormat },
    /// A font installed on the device, by full name or PostScript name.
    Local(String),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum FontFormat {
    TrueType,
    OpenType,
    Woff2,
}

impl FontFormat {
    pub fn as_str(self) -> &'static str {
        match self {
            FontFormat::TrueType => "truetype",
            FontFormat::OpenType => "opentype",
            FontFormat::Woff2 => "woff2",
        }
    }

    /// From a `format()` hint (CSS Fonts 4 names; the `-variations` forms are the same files).
    pub fn from_hint(hint: &str) -> Option<FontFormat> {
        Some(match text::lower(hint).trim_end_matches("-variations") {
            "truetype" => FontFormat::TrueType,
            "opentype" => FontFormat::OpenType,
            "woff2" => FontFormat::Woff2,
            _ => return None,
        })
    }

    /// From a file name's extension.
    pub fn from_path(path: &str) -> Option<FontFormat> {
        let path = path.split(['?', '#']).next().unwrap_or(path);
        let ext = path.rsplit_once('.').map(|(_, e)| e.to_ascii_lowercase())?;
        Some(match ext.as_str() {
            "ttf" => FontFormat::TrueType,
            "otf" => FontFormat::OpenType,
            "woff2" => FontFormat::Woff2,
            _ => return None,
        })
    }
}

/// `font-style` descriptor.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum FontFaceStyle {
    Normal,
    Italic,
    /// Oblique angle range in degrees (CSS default `oblique` = 14deg).
    Oblique(f32, f32),
}

/// `font-display` (recorded, no effect on native: see the module docs).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum FontDisplay {
    #[default]
    Auto,
    Block,
    Swap,
    Fallback,
    Optional,
}

impl FontDisplay {
    pub fn as_str(self) -> &'static str {
        match self {
            FontDisplay::Auto => "auto",
            FontDisplay::Block => "block",
            FontDisplay::Swap => "swap",
            FontDisplay::Fallback => "fallback",
            FontDisplay::Optional => "optional",
        }
    }
}

/// A parsed `@font-face` rule.
#[derive(Clone, Debug, PartialEq)]
pub struct FontFaceRule {
    /// The family name, unquoted (matched ASCII case-insensitively).
    pub family: String,
    /// In priority order: the first source a host can load is the face.
    pub sources: Vec<FontSource>,
    /// Weight range (1..=1000); `auto` / absent = 400.
    pub weight: (f32, f32),
    pub style: FontFaceStyle,
    /// Width range in percent; absent = 100%.
    pub stretch: (f32, f32),
    /// Inclusive code point ranges; absent = every code point.
    pub unicode_range: Vec<(u32, u32)>,
    pub display: FontDisplay,
}

impl FontFaceRule {
    /// Whether `c` is in the face's `unicode-range`.
    pub fn covers(&self, c: u32) -> bool {
        self.unicode_range.iter().any(|&(a, b)| a <= c && c <= b)
    }

    /// The rule as a canonical `@font-face` body (every descriptor, in a fixed order), as
    /// `bake build` writes it into the bundle manifest; [`parse_font_face`] reads it back equal.
    pub fn to_css(&self) -> String {
        let q = |s: &str| format!("\"{}\"", s.replace('\\', "\\\\").replace('"', "\\\""));
        let num = |v: f32| text::format_number(v as f64);
        let sources: Vec<String> = self
            .sources
            .iter()
            .map(|s| match s {
                FontSource::Url { url, format } => format!("url({}) format(\"{}\")", q(url), format.as_str()),
                FontSource::Local(name) => format!("local({})", q(name)),
            })
            .collect();
        let style = match self.style {
            FontFaceStyle::Normal => "normal".to_owned(),
            FontFaceStyle::Italic => "italic".to_owned(),
            FontFaceStyle::Oblique(a, b) => format!("oblique {}deg {}deg", num(a), num(b)),
        };
        let ranges: Vec<String> = self.unicode_range.iter().map(|(a, b)| format!("U+{a:X}-{b:X}")).collect();
        format!(
            "font-family: {}; src: {}; font-weight: {} {}; font-style: {}; font-stretch: {}% {}%; unicode-range: {}; font-display: {}",
            q(&self.family),
            sources.join(", "),
            num(self.weight.0),
            num(self.weight.1),
            style,
            num(self.stretch.0),
            num(self.stretch.1),
            ranges.join(", "),
            self.display.as_str()
        )
    }
}

/// Why a rule cannot be honoured on native: a lint rule id and what was found.
#[derive(Clone, Debug, PartialEq)]
pub struct FontFaceError {
    pub id: &'static str,
    pub what: String,
}

fn err(id: &'static str, what: impl Into<String>) -> FontFaceError {
    FontFaceError { id, what: what.into() }
}

pub const ALL_CODE_POINTS: (u32, u32) = (0, 0x10FFFF);

/// Parses the body of an `@font-face` block (the text between the braces). Returns the rule, or
/// every problem found (a rule with an error is not registered).
pub fn parse_font_face(body: &str) -> Result<FontFaceRule, Vec<FontFaceError>> {
    parse_font_face_for(body, None)
}

/// [`parse_font_face`] for one native target (`android` cannot load WOFF2: `Typeface` reads
/// TrueType / OpenType only).
pub fn parse_font_face_for(body: &str, target: Option<&str>) -> Result<FontFaceRule, Vec<FontFaceError>> {
    let body = text::strip_comments(body);
    let mut errors = Vec::new();
    let mut rule = FontFaceRule {
        family: String::new(),
        sources: Vec::new(),
        weight: (400.0, 400.0),
        style: FontFaceStyle::Normal,
        stretch: (100.0, 100.0),
        unicode_range: vec![ALL_CODE_POINTS],
        display: FontDisplay::Auto,
    };
    let mut has_src = false;
    for item in text::split_top_level(&body, b';') {
        if item.is_empty() {
            continue;
        }
        let Some(colon) = item.find(':') else {
            errors.push(err("css-font-face-descriptor", format!("`{item}` in @font-face")));
            continue;
        };
        let name = text::lower(text::trim(&item[..colon]));
        let value = text::trim(&item[colon + 1..]);
        let invalid = |name: &str| err("css-font-face-descriptor", format!("the @font-face descriptor `{name}: {value}`"));
        match name.as_str() {
            "font-family" => match family(value) {
                Some(f) => rule.family = f,
                None => errors.push(invalid(&name)),
            },
            "src" => {
                has_src = true;
                match sources(value, target) {
                    Ok(s) => rule.sources = s,
                    Err(mut e) => errors.append(&mut e),
                }
            }
            "font-weight" => match range(value, weight_value, (400.0, 400.0)) {
                Some(w) => rule.weight = w,
                None => errors.push(invalid(&name)),
            },
            "font-stretch" => match range(value, stretch_value, (100.0, 100.0)) {
                Some(s) => rule.stretch = s,
                None => errors.push(invalid(&name)),
            },
            "font-style" => match style(value) {
                Some(s) => rule.style = s,
                None => errors.push(invalid(&name)),
            },
            "unicode-range" => match unicode_range(value) {
                Some(r) => rule.unicode_range = r,
                None => errors.push(invalid(&name)),
            },
            "font-display" => match text::lower(value).as_str() {
                "auto" => rule.display = FontDisplay::Auto,
                "block" => rule.display = FontDisplay::Block,
                "swap" => rule.display = FontDisplay::Swap,
                "fallback" => rule.display = FontDisplay::Fallback,
                "optional" => rule.display = FontDisplay::Optional,
                _ => errors.push(invalid(&name)),
            },
            _ => errors.push(err("css-font-face-descriptor", format!("the @font-face descriptor `{name}`"))),
        }
    }
    if rule.family.is_empty() || !has_src {
        let missing = match (rule.family.is_empty(), has_src) {
            (true, false) => "font-family and src",
            (true, true) => "font-family",
            _ => "src",
        };
        errors.push(err("css-font-face-incomplete", format!("@font-face without {missing}")));
    }
    if errors.is_empty() { Ok(rule) } else { Err(errors) }
}

/// A family name: one string, or identifiers (joined by single spaces). Generic families and
/// CSS-wide keywords are not valid names.
fn family(value: &str) -> Option<String> {
    let v = text::trim(value);
    if v.starts_with('"') || v.starts_with('\'') {
        let name = text::unquote(v);
        return (!name.is_empty() && name.len() + 2 <= v.len()).then_some(name);
    }
    let words: Vec<&str> = v.split_ascii_whitespace().collect();
    if words.is_empty() || words.iter().any(|w| !w.chars().all(|c| c.is_alphanumeric() || c == '-' || c == '_' || !c.is_ascii())) {
        return None;
    }
    let lower = text::lower(v);
    const RESERVED: &[&str] = &["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "inherit", "initial", "unset", "default", "revert", "revert-layer"];
    if words.len() == 1 && RESERVED.contains(&lower.as_str()) {
        return None;
    }
    Some(words.join(" "))
}

fn sources(value: &str, target: Option<&str>) -> Result<Vec<FontSource>, Vec<FontFaceError>> {
    let mut out = Vec::new();
    let mut errors = Vec::new();
    for entry in text::split_top_level(value, b',') {
        let parts = text::components_ex(&entry, false);
        let Some(first) = parts.first() else {
            errors.push(err("css-font-face-descriptor", format!("an empty `src` entry in `src: {value}`")));
            continue;
        };
        if let Some((fname, args)) = text::function(first)
            && fname == "local"
        {
            let name = text::unquote(text::trim(args));
            if name.is_empty() || parts.len() > 1 {
                errors.push(err("css-font-face-descriptor", format!("`{entry}` in @font-face src")));
            } else if target == Some("android") {
                // Android has no lookup of installed fonts by full or PostScript name: the face
                // would never load there.
                errors.push(err("css-font-face-format", format!("`local({name})` on android (fonts load only from the app's .ttf / .otf files)")));
            } else {
                out.push(FontSource::Local(name));
            }
            continue;
        }
        let url = match text::function(first) {
            Some((fname, args)) if fname == "url" || fname == "src" => text::unquote(text::trim(args)),
            _ => {
                errors.push(err("css-font-face-descriptor", format!("`{entry}` in @font-face src")));
                continue;
            }
        };
        let lower = text::lower(&url);
        if lower.starts_with("http:") || lower.starts_with("https:") || lower.starts_with("//") || (lower.contains("://") && !lower.starts_with("file:")) {
            errors.push(err("css-font-face-remote", format!("the remote font `{url}`")));
            continue;
        }
        if lower.starts_with("data:") || lower.starts_with("blob:") || lower.starts_with("file:") || lower.is_empty() {
            errors.push(err("css-font-face-format", format!("the font source `{}`", short(&url))));
            continue;
        }
        let mut hint = None;
        let mut ok = true;
        for p in &parts[1..] {
            match text::function(p) {
                Some((f, args)) if f == "format" => {
                    let h = text::unquote(text::trim(args));
                    match FontFormat::from_hint(&h) {
                        Some(fmt) => hint = Some(fmt),
                        None => {
                            errors.push(err("css-font-face-format", format!("the font format `{h}` of `{url}`")));
                            ok = false;
                        }
                    }
                }
                Some((f, _)) if f == "tech" => {
                    errors.push(err("css-font-face-format", format!("`{p}` (font technologies) of `{url}`")));
                    ok = false;
                }
                _ => {
                    errors.push(err("css-font-face-descriptor", format!("`{entry}` in @font-face src")));
                    ok = false;
                }
            }
        }
        if !ok {
            continue;
        }
        let Some(by_name) = FontFormat::from_path(&url) else {
            errors.push(err("css-font-face-format", format!("the font file `{url}` (not .ttf, .otf or .woff2)")));
            continue;
        };
        let format = hint.unwrap_or(by_name);
        if format != by_name && !(matches!(format, FontFormat::TrueType | FontFormat::OpenType) && matches!(by_name, FontFormat::TrueType | FontFormat::OpenType)) {
            errors.push(err("css-font-face-format", format!("`{url}` declared as format(\"{}\")", format.as_str())));
            continue;
        }
        if by_name == FontFormat::Woff2 && target == Some("android") {
            errors.push(err("css-font-face-format", format!("the WOFF2 font `{url}` on android (Typeface reads TrueType / OpenType)")));
            continue;
        }
        out.push(FontSource::Url { url, format: by_name });
    }
    if errors.is_empty() { Ok(out) } else { Err(errors) }
}

fn short(url: &str) -> String {
    if url.len() > 32 { format!("{}...", &url[..url.char_indices().nth(29).map_or(url.len(), |(i, _)| i)]) } else { url.to_owned() }
}

/// One or two values (`auto` = `default`); a reversed range is swapped (CSS Fonts 4).
fn range(value: &str, one: fn(&str) -> Option<f32>, default: (f32, f32)) -> Option<(f32, f32)> {
    let parts: Vec<&str> = value.split_ascii_whitespace().collect();
    match parts.as_slice() {
        [v] if text::lower(v) == "auto" => Some(default),
        [v] => one(v).map(|x| (x, x)),
        [a, b] => {
            let (a, b) = (one(a)?, one(b)?);
            Some((a.min(b), a.max(b)))
        }
        _ => None,
    }
}

fn weight_value(v: &str) -> Option<f32> {
    match text::lower(v).as_str() {
        "normal" => Some(400.0),
        "bold" => Some(700.0),
        _ => text::number(v).filter(|w| (1.0..=1000.0).contains(w)).map(|w| w as f32),
    }
}

fn stretch_value(v: &str) -> Option<f32> {
    Some(match text::lower(v).as_str() {
        "ultra-condensed" => 50.0,
        "extra-condensed" => 62.5,
        "condensed" => 75.0,
        "semi-condensed" => 87.5,
        "normal" => 100.0,
        "semi-expanded" => 112.5,
        "expanded" => 125.0,
        "extra-expanded" => 150.0,
        "ultra-expanded" => 200.0,
        _ => match text::dimension(v)? {
            (p, u) if u == "%" && p >= 0.0 => p as f32,
            _ => return None,
        },
    })
}

fn angle(v: &str) -> Option<f32> {
    let (n, unit) = text::dimension(v)?;
    let deg = match unit.as_str() {
        "deg" => n,
        "rad" => n.to_degrees(),
        "grad" => n * 0.9,
        "turn" => n * 360.0,
        "" if n == 0.0 => 0.0,
        _ => return None,
    };
    (-90.0..=90.0).contains(&deg).then_some(deg as f32)
}

fn style(value: &str) -> Option<FontFaceStyle> {
    let parts: Vec<&str> = value.split_ascii_whitespace().collect();
    let first = text::lower(parts.first()?);
    Some(match (first.as_str(), &parts[1..]) {
        ("normal", []) | ("auto", []) => FontFaceStyle::Normal,
        ("italic", []) => FontFaceStyle::Italic,
        ("oblique", []) => FontFaceStyle::Oblique(14.0, 14.0),
        ("oblique", [a]) => {
            let a = angle(a)?;
            FontFaceStyle::Oblique(a, a)
        }
        ("oblique", [a, b]) => {
            let (a, b) = (angle(a)?, angle(b)?);
            FontFaceStyle::Oblique(a.min(b), a.max(b))
        }
        _ => return None,
    })
}

/// `U+26`, `U+0-7F`, `U+4??` (wildcards), comma separated.
fn unicode_range(value: &str) -> Option<Vec<(u32, u32)>> {
    let mut out = Vec::new();
    for part in text::split_top_level(value, b',') {
        let p = text::trim(&part);
        let rest = p.strip_prefix("U+").or_else(|| p.strip_prefix("u+"))?;
        let (a, b) = if let Some((a, b)) = rest.split_once('-') {
            (u32::from_str_radix(a, 16).ok()?, u32::from_str_radix(b, 16).ok()?)
        } else if rest.contains('?') {
            let digits = rest.trim_end_matches('?');
            let q = rest.len() - digits.len();
            if rest.len() > 6 || digits.contains('?') {
                return None;
            }
            let base = if digits.is_empty() { 0 } else { u32::from_str_radix(digits, 16).ok()? };
            (base << (4 * q), ((base + 1) << (4 * q)) - 1)
        } else {
            let v = u32::from_str_radix(rest, 16).ok()?;
            (v, v)
        };
        if rest.split('-').any(|h| h.len() > 6) || a > b || b > 0x10FFFF {
            return None;
        }
        out.push((a, b));
    }
    (!out.is_empty()).then_some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn descriptors() {
        let r = parse_font_face(
            r#"font-family: "Bake Face"; src: local("Bake Face Regular"), url(fonts/a.woff2) format("woff2-variations"), url('b.ttf');
               font-weight: 700 300; font-style: oblique 10deg 20deg; font-stretch: condensed 100%;
               unicode-range: U+0-7F, U+4??, u+1F600; font-display: swap"#,
        )
        .unwrap();
        assert_eq!(r.family, "Bake Face");
        assert_eq!(
            r.sources,
            vec![
                FontSource::Local("Bake Face Regular".into()),
                FontSource::Url { url: "fonts/a.woff2".into(), format: FontFormat::Woff2 },
                FontSource::Url { url: "b.ttf".into(), format: FontFormat::TrueType },
            ]
        );
        assert_eq!(r.weight, (300.0, 700.0));
        assert_eq!(r.style, FontFaceStyle::Oblique(10.0, 20.0));
        assert_eq!(r.stretch, (75.0, 100.0));
        assert_eq!(r.unicode_range, vec![(0, 0x7F), (0x400, 0x4FF), (0x1F600, 0x1F600)]);
        assert_eq!(r.display, FontDisplay::Swap);
        assert!(r.covers(0x41) && r.covers(0x4AA) && !r.covers(0x500));
        let d = parse_font_face("font-family: Brand Sans; src: url(x.otf)").unwrap();
        assert_eq!((d.family.as_str(), d.weight, d.style, d.stretch), ("Brand Sans", (400.0, 400.0), FontFaceStyle::Normal, (100.0, 100.0)));
        assert_eq!(d.unicode_range, vec![ALL_CODE_POINTS]);
        // The manifest form reads back equal.
        assert_eq!(parse_font_face(&r.to_css()).unwrap(), r);
        assert_eq!(parse_font_face(&d.to_css()).unwrap(), d);
    }

    fn ids(body: &str, target: Option<&str>) -> Vec<&'static str> {
        parse_font_face_for(body, target).err().unwrap_or_default().iter().map(|e| e.id).collect()
    }

    #[test]
    fn errors() {
        assert_eq!(ids("font-family: X; src: url(https://cdn.example.com/x.woff2)", None), ["css-font-face-remote"]);
        assert_eq!(ids("font-family: X; src: url(//cdn.example.com/x.woff2)", None), ["css-font-face-remote"]);
        assert_eq!(ids("font-family: X; src: url(x.woff)", None), ["css-font-face-format"]);
        assert_eq!(ids("font-family: X; src: url(x.ttf) format(\"woff\")", None), ["css-font-face-format"]);
        assert_eq!(ids("font-family: X; src: url(x.ttf) tech(color-COLRv1)", None), ["css-font-face-format"]);
        assert_eq!(ids("font-family: X; src: url(data:font/ttf;base64,AAAA)", None), ["css-font-face-format"]);
        assert_eq!(ids("font-family: X; src: url(x.woff2)", Some("android")), ["css-font-face-format"]);
        assert!(ids("font-family: X; src: url(x.woff2)", Some("windows")).is_empty());
        assert_eq!(ids("font-family: X; src: local(\"X Regular\"), url(x.ttf)", Some("android")), ["css-font-face-format"]);
        assert!(ids("font-family: X; src: local(\"X Regular\"), url(x.ttf)", Some("ios")).is_empty());
        assert_eq!(ids("font-family: X; src: url(x.ttf); size-adjust: 90%", None), ["css-font-face-descriptor"]);
        assert_eq!(ids("font-family: X; src: url(x.ttf); font-weight: heavy", None), ["css-font-face-descriptor"]);
        assert_eq!(ids("font-family: X; src: url(x.ttf); unicode-range: U+80-20", None), ["css-font-face-descriptor"]);
        assert_eq!(ids("src: url(x.ttf)", None), ["css-font-face-incomplete"]);
        assert_eq!(ids("font-family: serif; src: url(x.ttf)", None), ["css-font-face-descriptor", "css-font-face-incomplete"]);
    }
}
