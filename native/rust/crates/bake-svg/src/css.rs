//! The CSS of inline SVG: `<style>` sheets (type, class, id, attribute and universal selectors,
//! descendant and child combinators, selector lists), `style` attributes and `var()`.
//!
//! [`lint_sheet`] lists what this subset does not handle, so the build can refuse it;
//! at run time the same rules and declarations are skipped.

use std::collections::HashMap;

use crate::SvgElement;

/// Properties the renderer reads (also as presentation attributes, except `mask-type` and the
/// custom properties).
pub const PROPERTIES: &[&str] = &[
    "clip-path",
    "clip-rule",
    "color",
    "display",
    "dominant-baseline",
    "fill",
    "fill-opacity",
    "fill-rule",
    "font-family",
    "font-size",
    "font-style",
    "font-weight",
    "mask",
    "mask-type",
    "opacity",
    "overflow",
    "stop-color",
    "stop-opacity",
    "stroke",
    "stroke-dasharray",
    "stroke-dashoffset",
    "stroke-linecap",
    "stroke-linejoin",
    "stroke-miterlimit",
    "stroke-opacity",
    "stroke-width",
    "text-anchor",
    "visibility",
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Combinator {
    Descendant,
    Child,
}

#[derive(Clone, Debug, Default, PartialEq)]
struct Compound {
    tag: Option<String>,
    id: Option<String>,
    classes: Vec<String>,
    /// `[name]` (None) or `[name=value]`.
    attributes: Vec<(String, Option<String>)>,
}

#[derive(Clone, Debug, PartialEq)]
struct Selector {
    /// Rightmost compound first; each with the combinator to the compound on its left.
    parts: Vec<(Compound, Option<Combinator>)>,
    specificity: (u32, u32, u32),
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Declaration {
    pub name: String,
    pub value: String,
    pub important: bool,
}

#[derive(Clone, Debug, PartialEq)]
struct Rule {
    selectors: Vec<Selector>,
    declarations: Vec<Declaration>,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Sheet {
    rules: Vec<Rule>,
}

/// One CSS construct the SVG subset does not handle.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CssIssue {
    /// `at-rule`, `selector` or `property`.
    pub kind: &'static str,
    pub subject: String,
}

fn strip_comments(css: &str) -> String {
    let mut out = String::with_capacity(css.len());
    let mut rest = css;
    while let Some(i) = rest.find("/*") {
        out.push_str(&rest[..i]);
        match rest[i + 2..].find("*/") {
            Some(j) => rest = &rest[i + 2 + j + 2..],
            None => return out,
        }
    }
    out.push_str(rest);
    out
}

/// Splits on `sep` outside parentheses, brackets and quotes.
fn split_top(s: &str, sep: char) -> Vec<&str> {
    let mut out = Vec::new();
    let mut depth = 0i32;
    let mut quote: Option<char> = None;
    let mut start = 0;
    for (i, c) in s.char_indices() {
        match (quote, c) {
            (Some(q), c) if c == q => quote = None,
            (Some(_), _) => {}
            (None, '"' | '\'') => quote = Some(c),
            (None, '(' | '[') => depth += 1,
            (None, ')' | ']') => depth -= 1,
            (None, c) if c == sep && depth == 0 => {
                out.push(&s[start..i]);
                start = i + c.len_utf8();
            }
            _ => {}
        }
    }
    out.push(&s[start..]);
    out
}

/// `name: value [!important]` declarations of a block or a `style` attribute.
pub(crate) fn declarations(block: &str) -> Vec<Declaration> {
    split_top(block, ';')
        .into_iter()
        .filter_map(|d| {
            let (name, value) = d.split_once(':')?;
            let name = name.trim();
            if name.is_empty() {
                return None;
            }
            let mut value = value.trim();
            let mut important = false;
            if let Some(i) = value.to_ascii_lowercase().rfind("!important") {
                value = value[..i].trim_end();
                important = true;
            }
            let name = if name.starts_with("--") { name.to_owned() } else { name.to_ascii_lowercase() };
            Some(Declaration { name, value: value.to_owned(), important })
        })
        .collect()
}

fn ident_char(c: char) -> bool {
    c.is_alphanumeric() || c == '-' || c == '_' || !c.is_ascii()
}

fn parse_compound(s: &str) -> Option<Compound> {
    let mut c = Compound::default();
    let chars: Vec<char> = s.chars().collect();
    let mut i = 0;
    let ident = |i: &mut usize| -> String {
        let start = *i;
        while *i < chars.len() && ident_char(chars[*i]) {
            *i += 1;
        }
        chars[start..*i].iter().collect()
    };
    if i < chars.len() && chars[i] == '*' {
        i += 1;
    } else if i < chars.len() && ident_char(chars[i]) {
        c.tag = Some(ident(&mut i));
    }
    while i < chars.len() {
        match chars[i] {
            '.' => {
                i += 1;
                let name = ident(&mut i);
                if name.is_empty() {
                    return None;
                }
                c.classes.push(name);
            }
            '#' => {
                i += 1;
                let name = ident(&mut i);
                if name.is_empty() || c.id.is_some() {
                    return None;
                }
                c.id = Some(name);
            }
            '[' => {
                let end = chars[i..].iter().position(|&ch| ch == ']')? + i;
                let inner: String = chars[i + 1..end].iter().collect();
                i = end + 1;
                match inner.split_once('=') {
                    Some((name, value)) => {
                        let name = name.trim();
                        if name.ends_with(['~', '|', '^', '$', '*']) {
                            return None;
                        }
                        let value = value.trim().trim_matches(['"', '\'']).to_owned();
                        c.attributes.push((name.to_owned(), Some(value)));
                    }
                    None => c.attributes.push((inner.trim().to_owned(), None)),
                }
            }
            _ => return None,
        }
    }
    Some(c)
}

fn parse_selector(s: &str) -> Option<Selector> {
    let s = s.trim();
    if s.is_empty() || s.contains(['+', '~', ':']) {
        return None;
    }
    // Tokens separated by whitespace and `>`.
    let mut parts = Vec::new();
    let mut pending: Option<Combinator> = None;
    let mut token = String::new();
    let mut in_brackets = false;
    let flush = |token: &mut String, pending: &mut Option<Combinator>, parts: &mut Vec<(String, Option<Combinator>)>| {
        if !token.is_empty() {
            let comb = if parts.is_empty() { None } else { Some(pending.take().unwrap_or(Combinator::Descendant)) };
            parts.push((std::mem::take(token), comb));
            *pending = None;
        }
    };
    let mut list: Vec<(String, Option<Combinator>)> = Vec::new();
    for ch in s.chars() {
        match ch {
            '[' => {
                in_brackets = true;
                token.push(ch);
            }
            ']' => {
                in_brackets = false;
                token.push(ch);
            }
            c if in_brackets => token.push(c),
            '>' => {
                flush(&mut token, &mut pending, &mut list);
                if list.is_empty() || pending.is_some() {
                    return None;
                }
                pending = Some(Combinator::Child);
            }
            c if c.is_whitespace() => flush(&mut token, &mut pending, &mut list),
            c => token.push(c),
        }
    }
    flush(&mut token, &mut pending, &mut list);
    if pending.is_some() || list.is_empty() {
        return None;
    }
    // list is left to right; each entry's combinator links it to the entry before it.
    let mut specificity = (0, 0, 0);
    let mut compounds = Vec::new();
    for (text, comb) in &list {
        let c = parse_compound(text)?;
        specificity.0 += u32::from(c.id.is_some());
        specificity.1 += (c.classes.len() + c.attributes.len()) as u32;
        specificity.2 += u32::from(c.tag.is_some());
        compounds.push((c, *comb));
    }
    // Store rightmost first, each with the combinator to its left neighbour.
    let n = compounds.len();
    for i in (0..n).rev() {
        let comb = compounds[i].1;
        parts.push((compounds[i].0.clone(), comb));
    }
    Some(Selector { parts, specificity })
}

fn supported_property(name: &str) -> bool {
    name.starts_with("--") || PROPERTIES.contains(&name)
}

/// Rules of a `<style>` sheet, and what it contains that the subset does not handle.
fn parse_sheet(css: &str) -> (Sheet, Vec<CssIssue>) {
    parse_sheet_keeping(css, &supported_property)
}

/// [`parse_sheet`] keeping the declarations `keep` accepts (the others are issues).
fn parse_sheet_keeping(css: &str, keep_property: &dyn Fn(&str) -> bool) -> (Sheet, Vec<CssIssue>) {
    let css = strip_comments(css);
    let mut sheet = Sheet::default();
    let mut issues = Vec::new();
    let mut rest = css.as_str();
    loop {
        rest = rest.trim_start();
        if rest.is_empty() {
            break;
        }
        if rest.starts_with('@') {
            let name: String = rest[1..].chars().take_while(|&c| ident_char(c)).collect();
            issues.push(CssIssue { kind: "at-rule", subject: format!("@{name}") });
            // Skip the statement or the block (nested braces included).
            let mut depth = 0;
            let mut end = rest.len();
            for (i, c) in rest.char_indices() {
                match c {
                    ';' if depth == 0 => {
                        end = i + 1;
                        break;
                    }
                    '{' => depth += 1,
                    '}' => {
                        depth -= 1;
                        if depth == 0 {
                            end = i + 1;
                            break;
                        }
                    }
                    _ => {}
                }
            }
            rest = &rest[end..];
            continue;
        }
        let Some(open) = rest.find('{') else { break };
        let Some(close) = rest[open..].find('}').map(|c| c + open) else { break };
        let prelude = &rest[..open];
        let block = &rest[open + 1..close];
        rest = &rest[close + 1..];
        let mut selectors = Vec::new();
        let mut ok = true;
        for s in split_top(prelude, ',') {
            match parse_selector(s) {
                Some(sel) => selectors.push(sel),
                None => {
                    issues.push(CssIssue { kind: "selector", subject: s.trim().to_owned() });
                    ok = false;
                }
            }
        }
        let decls: Vec<_> = declarations(block)
            .into_iter()
            .filter(|d| {
                let keep = keep_property(&d.name);
                if !keep {
                    issues.push(CssIssue { kind: "property", subject: d.name.clone() });
                }
                keep
            })
            .collect();
        // An invalid selector drops the whole rule, as in CSS.
        if ok && !decls.is_empty() {
            sheet.rules.push(Rule { selectors, declarations: decls });
        }
    }
    (sheet, issues)
}

/// What a `<style>` sheet of an inline SVG uses that native does not draw.
pub fn lint_sheet(css: &str) -> Vec<CssIssue> {
    parse_sheet(css).1
}

/// Declarations of a `style` attribute the subset does not handle.
pub fn lint_style_attribute(style: &str) -> Vec<CssIssue> {
    declarations(style)
        .into_iter()
        .filter(|d| !supported_property(&d.name))
        .map(|d| CssIssue { kind: "property", subject: d.name })
        .collect()
}

impl Sheet {
    /// The sheet of every `<style>` in the tree, in document order.
    pub(crate) fn collect(root: &SvgElement) -> Self {
        let mut css = String::new();
        fn walk(e: &SvgElement, css: &mut String) {
            if e.local_name() == "style" {
                let ty = e.attribute("type").unwrap_or("text/css");
                if ty.is_empty() || ty.eq_ignore_ascii_case("text/css") {
                    css.push_str(&e.text_content());
                    css.push('\n');
                }
                return;
            }
            for c in &e.children {
                walk(c, css);
            }
        }
        walk(root, &mut css);
        if css.is_empty() {
            return Self::default();
        }
        parse_sheet(&css).0
    }

    pub(crate) fn is_empty(&self) -> bool {
        self.rules.is_empty()
    }

    /// Matched declarations of `el` (ancestors nearest first), in cascade order: normal ones by
    /// specificity then source order, then `!important` ones the same way. Inline `style`
    /// declarations go between the two groups (the caller adds them).
    pub(crate) fn matched(&self, el: &SvgElement, ancestors: &[&SvgElement]) -> (Vec<Declaration>, Vec<Declaration>) {
        let mut hits: Vec<((u32, u32, u32), usize, &Rule)> = Vec::new();
        for (order, rule) in self.rules.iter().enumerate() {
            if let Some(spec) = rule.selectors.iter().filter(|s| matches(s, el, ancestors)).map(|s| s.specificity).max() {
                hits.push((spec, order, rule));
            }
        }
        hits.sort_by_key(|h| (h.0, h.1));
        let mut normal = Vec::new();
        let mut important = Vec::new();
        for (_, _, rule) in hits {
            for d in &rule.declarations {
                if d.important { important.push(d.clone()) } else { normal.push(d.clone()) }
            }
        }
        (normal, important)
    }
}

fn classes(el: &SvgElement) -> impl Iterator<Item = &str> {
    el.exact("class")
        .or_else(|| el.exact("className"))
        .unwrap_or("")
        .split_ascii_whitespace()
}

fn compound_matches(c: &Compound, el: &SvgElement) -> bool {
    if let Some(tag) = &c.tag
        && !el.tag.eq_ignore_ascii_case(tag)
        && if el.tag.is_ascii() { !el.local_tag_is(tag) } else { el.local_name() != tag.to_ascii_lowercase() }
    {
        return false;
    }
    if let Some(id) = &c.id
        && el.exact("id") != Some(id.as_str())
    {
        return false;
    }
    if !c.classes.iter().all(|k| classes(el).any(|x| x == k)) {
        return false;
    }
    c.attributes.iter().all(|(name, value)| match (el.attribute(name), value) {
        (Some(v), Some(want)) => v == want,
        (Some(_), None) => true,
        (None, _) => false,
    })
}

fn matches(s: &Selector, el: &SvgElement, ancestors: &[&SvgElement]) -> bool {
    fn rec(parts: &[(Compound, Option<Combinator>)], el: &SvgElement, ancestors: &[&SvgElement]) -> bool {
        let Some(((c, comb), rest)) = parts.split_first() else { return true };
        if !compound_matches(c, el) {
            return false;
        }
        match comb {
            None => true,
            Some(Combinator::Child) => {
                ancestors.split_first().is_some_and(|(p, up)| rec(rest, p, up))
            }
            Some(Combinator::Descendant) => {
                (0..ancestors.len()).any(|i| rec(rest, ancestors[i], &ancestors[i + 1..]))
            }
        }
    }
    rec(&s.parts, el, ancestors)
}

/// Substitutes `var(--name[, fallback])` with the custom properties in `vars`. None when a
/// variable has no value and no fallback (the declaration is then invalid at computed time).
pub(crate) fn substitute(value: &str, vars: &HashMap<String, String>) -> Option<String> {
    fn go(value: &str, vars: &HashMap<String, String>, depth: u32) -> Option<String> {
        if depth > 16 {
            return None;
        }
        let Some(i) = value.find("var(") else { return Some(value.to_owned()) };
        let mut out = value[..i].to_owned();
        let body_start = i + 4;
        let mut d = 1;
        let mut end = None;
        for (k, c) in value[body_start..].char_indices() {
            match c {
                '(' => d += 1,
                ')' => {
                    d -= 1;
                    if d == 0 {
                        end = Some(body_start + k);
                        break;
                    }
                }
                _ => {}
            }
        }
        let end = end?;
        let body = &value[body_start..end];
        let (name, fallback) = match split_top(body, ',').as_slice() {
            [name] => (name.trim(), None),
            [name, ..] => (name.trim(), Some(body[body.find(',').unwrap() + 1..].trim())),
            [] => return None,
        };
        let replaced = match vars.get(name).filter(|v| !v.trim().is_empty()) {
            Some(v) => go(v, vars, depth + 1)?,
            None => go(fallback?, vars, depth + 1)?,
        };
        out.push_str(&replaced);
        out.push_str(&go(&value[end + 1..], vars, depth)?);
        Some(out)
    }
    go(value, vars, 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn selectors_and_specificity() {
        let (sheet, issues) = parse_sheet(
            ".a{fill:red} g > path.a { fill: blue } #x{fill:green} path:hover{fill:pink} @media (x){.a{fill:red}} .b{filter:blur(1px)}",
        );
        assert_eq!(sheet.rules.len(), 3);
        assert_eq!(
            issues,
            vec![
                CssIssue { kind: "selector", subject: "path:hover".into() },
                CssIssue { kind: "at-rule", subject: "@media".into() },
                CssIssue { kind: "property", subject: "filter".into() },
            ]
        );
        let mut g = SvgElement::new("g");
        g.attributes.insert("id".into(), "x".into());
        let mut p = SvgElement::new("path");
        p.attributes.insert("class".into(), "a".into());
        let (normal, _) = sheet.matched(&p, &[&g]);
        assert_eq!(normal.iter().map(|d| d.value.as_str()).collect::<Vec<_>>(), ["red", "blue"]);
    }

    #[test]
    fn vars() {
        let mut v = HashMap::new();
        v.insert("--a".to_owned(), "red".to_owned());
        v.insert("--b".to_owned(), "var(--a)".to_owned());
        assert_eq!(substitute("var(--b)", &v).as_deref(), Some("red"));
        assert_eq!(substitute("var(--c, blue)", &v).as_deref(), Some("blue"));
        assert_eq!(substitute("var(--c, var(--a))", &v).as_deref(), Some("red"));
        assert_eq!(substitute("var(--c)", &v), None);
    }
}

/// CSS properties that apply to SVG content and that the renderer does not draw: on an SVG
/// element (its `style`, or an app rule that matches it) they are a build error, not
/// ignored. native-support.json lists the same (`svg.unsupportedCss`).
pub const UNSUPPORTED_PROPERTIES: &[&str] = &[
    "alignment-baseline",
    "animation",
    "baseline-shift",
    "color-interpolation",
    "color-interpolation-filters",
    "filter",
    "font",
    "font-stretch",
    "font-variant",
    "image-rendering",
    "isolation",
    "letter-spacing",
    "marker",
    "marker-end",
    "marker-mid",
    "marker-start",
    "mix-blend-mode",
    "paint-order",
    "shape-rendering",
    "text-decoration",
    "transform",
    "transition",
    "vector-effect",
    "word-spacing",
    "writing-mode",
];

/// An app style sheet's rules for inline SVG: the declarations of [`PROPERTIES`] (and custom
/// properties) in rules with selectors this subset matches. The core matches them against each
/// SVG element (with its HTML ancestors) and hands the result to the renderer in the element's
/// `style` (`bake_document::document::svg_element`).
#[derive(Clone, Debug, Default, PartialEq)]
pub struct SvgCss {
    sheet: Sheet,
    uses_ancestors: bool,
}

impl SvgCss {
    pub fn parse(css: &str) -> Self {
        let mut sheet = parse_sheet(css).0;
        sheet.rules.retain(|r| r.declarations.iter().any(|d| !d.name.starts_with("--")));
        Self::new(sheet)
    }

    fn new(sheet: Sheet) -> Self {
        let uses_ancestors = sheet.rules.iter().any(|r| r.selectors.iter().any(|s| s.parts.len() > 1));
        Self { sheet, uses_ancestors }
    }

    /// The rules' declarations of [`UNSUPPORTED_PROPERTIES`] only: what the build refuses on
    /// SVG elements (bake-document `native_support::check_svg`).
    pub fn unsupported(css: &str) -> Self {
        let sheet = parse_sheet_keeping(css, &|name| UNSUPPORTED_PROPERTIES.contains(&name)).0;
        Self::new(sheet)
    }

    pub fn is_empty(&self) -> bool {
        self.sheet.is_empty()
    }

    /// Whether any rule contains a selector that needs the element's ancestry.
    pub fn uses_ancestors(&self) -> bool {
        self.uses_ancestors
    }

    /// The property names of the declarations that match `el`.
    pub fn matched_properties(&self, el: &SvgElement, ancestors: &[&SvgElement]) -> Vec<String> {
        let (normal, important) = self.sheet.matched(el, ancestors);
        normal.into_iter().chain(important).filter(|d| !no_op(&d.value)).map(|d| d.name).collect()
    }

    /// The matched declarations of `el` (`ancestors` nearest first) as `style` text, in
    /// cascade order (normal ones by specificity and source order, then `!important` ones):
    /// prepended to the element's own `style`, which then wins over them.
    pub fn declarations(&self, el: &SvgElement, ancestors: &[&SvgElement]) -> String {
        let (normal, important) = self.sheet.matched(el, ancestors);
        let mut out = String::new();
        for d in normal.iter().chain(&important) {
            out.push_str(&d.name);
            out.push_str(": ");
            out.push_str(&d.value);
            if d.important {
                out.push_str(" !important");
            }
            out.push_str("; ");
        }
        out
    }
}

/// Properties in a `style` value that SVG content does not draw ([`UNSUPPORTED_PROPERTIES`]).
pub fn unsupported_in_style(style: &str) -> Vec<String> {
    declarations(style)
        .into_iter()
        .filter(|d| UNSUPPORTED_PROPERTIES.contains(&d.name.as_str()) && !no_op(&d.value))
        .map(|d| d.name)
        .collect()
}

/// A value that leaves an unsupported property at its no-effect state (`transition: none` in a
/// reset rule): nothing is lost by not drawing it.
pub fn no_op(value: &str) -> bool {
    matches!(
        value.trim().to_ascii_lowercase().as_str(),
        "none" | "normal" | "auto" | "initial" | "unset" | "inherit" | "revert" | "revert-layer"
    )
}
