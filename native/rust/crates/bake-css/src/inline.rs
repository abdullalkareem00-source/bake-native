//! The Octane `style` prop and presentation hints (port of `Cascade/InlineStyle.swift`).

use crate::element::El;
use crate::shorthands::{self, Declaration};
use crate::stylesheet::split_important;
use crate::text;
use crate::types::CssElement;

/// One value of an inline `style` object (the JS bridge's `[String: Any]`).
#[derive(Clone, Debug, PartialEq)]
pub enum InlineValue {
    Str(String),
    Number(f64),
    Bool(bool),
    Null,
}

impl From<&str> for InlineValue {
    fn from(s: &str) -> Self {
        InlineValue::Str(s.to_owned())
    }
}
impl From<String> for InlineValue {
    fn from(s: String) -> Self {
        InlineValue::Str(s)
    }
}
impl From<f64> for InlineValue {
    fn from(v: f64) -> Self {
        InlineValue::Number(v)
    }
}
impl From<f32> for InlineValue {
    fn from(v: f32) -> Self {
        InlineValue::Number(v as f64)
    }
}
impl From<i32> for InlineValue {
    fn from(v: i32) -> Self {
        InlineValue::Number(v as f64)
    }
}
impl From<i64> for InlineValue {
    fn from(v: i64) -> Self {
        InlineValue::Number(v as f64)
    }
}
impl From<bool> for InlineValue {
    fn from(v: bool) -> Self {
        InlineValue::Bool(v)
    }
}

/// React's `isUnitlessNumber` list (kebab-case, without vendor prefix).
const UNITLESS: &[&str] = &[
    "animation-iteration-count", "aspect-ratio", "border-image-outset", "border-image-slice", "border-image-width",
    "box-flex", "box-flex-group", "box-ordinal-group", "column-count", "columns", "flex", "flex-grow",
    "flex-positive", "flex-shrink", "flex-negative", "flex-order", "grid-area", "grid-row", "grid-row-end",
    "grid-row-span", "grid-row-start", "grid-column", "grid-column-end", "grid-column-span", "grid-column-start",
    "font-weight", "line-clamp", "line-height", "opacity", "order", "orphans", "scale", "tab-size", "widows",
    "z-index", "zoom", "fill-opacity", "flood-opacity", "stop-opacity", "stroke-dasharray", "stroke-dashoffset",
    "stroke-miterlimit", "stroke-opacity", "stroke-width",
];

fn kebab(key: &str) -> String {
    if key.starts_with("--") || key.contains('-') {
        return if key.starts_with("--") { key.to_owned() } else { text::lowercased(key) };
    }
    let mut out = String::with_capacity(key.len() + 4);
    for ch in key.chars() {
        if ch.is_uppercase() {
            out.push('-');
            out.extend(ch.to_lowercase());
        } else {
            out.push(ch);
        }
    }
    if out.starts_with("ms-") {
        out.insert(0, '-');
    }
    out
}

fn unprefixed(name: &str) -> &str {
    for p in ["-webkit-", "-moz-", "-ms-", "-o-"] {
        if let Some(r) = name.strip_prefix(p) {
            return r;
        }
    }
    name
}

/// String form of a style value, or None when React would drop it (null, booleans, "").
fn value_string(v: &InlineValue, property: &str) -> Option<String> {
    match v {
        InlineValue::Str(s) => {
            if s.is_empty() {
                None
            } else {
                Some(s.clone())
            }
        }
        InlineValue::Bool(_) | InlineValue::Null => None,
        InlineValue::Number(d) => {
            if !d.is_finite() {
                return None;
            }
            let s = text::format_number(*d);
            if *d == 0.0 || property.starts_with("--") || UNITLESS.contains(&unprefixed(property)) {
                return Some(s);
            }
            Some(s + "px")
        }
    }
}

pub(crate) fn declarations<K: AsRef<str>>(dict: &[(K, InlineValue)]) -> Vec<Declaration> {
    if dict.is_empty() {
        return Vec::new();
    }
    // Apply shorthands before longhands so the more specific longhand wins (the usual author
    // intent), each group sorted for determinism.
    let mut entries: Vec<(String, String)> = Vec::new();
    for (k, v) in dict {
        let name = kebab(k.as_ref());
        let Some(s) = value_string(v, &name) else { continue };
        entries.push((name, s));
    }
    entries.sort_by(|a, b| {
        let sa = shorthands::longhands(&a.0).is_some();
        let sb = shorthands::longhands(&b.0).is_some();
        sb.cmp(&sa).then_with(|| a.0.cmp(&b.0))
    });
    let mut out = Vec::new();
    for (name, raw) in &entries {
        let (value, important) = split_important(text::trim(raw));
        shorthands::build(name, value, important, &mut out);
    }
    out
}

// MARK: - Presentation hints

const SVG_TAGS: &[&str] = &[
    "svg", "g", "path", "circle", "rect", "line", "polyline", "polygon", "ellipse", "text", "tspan", "use",
    "symbol", "defs", "textpath", "image", "marker", "mask", "pattern", "clippath", "foreignobject", "switch", "a",
];
const SVG_ATTRIBUTES: &[&str] = &[
    "fill", "stroke", "stroke-width", "fill-opacity", "stroke-opacity", "opacity", "color", "display",
    "visibility", "font-size", "font-family", "font-weight", "font-style",
];
const SIZED_TAGS: &[&str] = &["svg", "img", "video", "canvas", "iframe", "embed", "object"];

/// Whether an element with `tag` may carry presentation hints (its style then depends on its
/// attributes beyond the matched rules: never shared between elements).
pub(crate) fn may_have_presentation_hints(tag: &str) -> bool {
    SVG_TAGS.contains(&tag) || SIZED_TAGS.contains(&tag)
}

/// SVG presentation attributes and HTML width/height attributes, cascaded as author-level
/// declarations with zero specificity (below every author rule).
pub(crate) fn presentation_hints<E: CssElement>(el: &El<E>, out: &mut Vec<Declaration>) {
    let tag = el.tag();
    let is_svg = SVG_TAGS.contains(&tag) && (tag != "a" || is_inside_svg(el));
    let sized = SIZED_TAGS.contains(&tag);
    if !(is_svg || sized) {
        return;
    }
    if is_svg {
        for &a in SVG_ATTRIBUTES {
            let Some(v) = el.attribute(a) else { continue };
            let mut value = v.into_owned();
            if (a == "stroke-width" || a == "font-size") && text::number(&value).is_some() {
                value.push_str("px");
            }
            shorthands::build(a, &value, false, out);
        }
    }
    if sized {
        for a in ["width", "height"] {
            let Some(v) = el.attribute(a) else { continue };
            let t = text::trim(&v);
            let value = if text::number(t).is_some() { format!("{t}px") } else { t.to_owned() };
            shorthands::build(a, &value, false, out);
        }
    }
}

fn is_inside_svg<E: CssElement>(el: &El<E>) -> bool {
    let mut cur = el.parent();
    while let Some(p) = cur {
        if p.tag() == "svg" {
            return true;
        }
        cur = p.parent();
    }
    false
}
