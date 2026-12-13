//! CSS nesting, lowered (CSS Nesting 1, as Chromium implements it): a style rule's block may hold
//! nested style rules (`&:hover { ... }`, `.child { ... }`, `> .x { ... }`) and nested conditional
//! rules (`@media (...) { ... }`, `@supports (-bake-native: true) { ... }`) among its declarations.
//! The parser ([`crate::stylesheet`]) and the lint ([`crate::lint`]) both walk a block with
//! [`split_body`] and resolve nested selectors with [`nest_selector`], so they agree on what a
//! nested rule means:
//!
//! - a nested style rule's selector gets the parent for `&` (`:is(parent)` unless the parent is
//!   one compound selector); without `&` it is relative to the parent (`& child`, `& > child`);
//! - a nested `@media` adds its condition to the enclosing ones (all must hold: `and`), and its
//!   declarations apply to the parent selector;
//! - declarations keep their order around nested rules (Chromium's nested declarations rules).

use crate::stylesheet::CssParser;

/// One item of a style rule's block.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum BodyItem {
    /// A declaration, `start..end` without the `;`.
    Decl(usize, usize),
    /// A nested rule: its prelude (`&:hover`, `@media (x)`) and the inside of its block.
    Rule { prelude: (usize, usize), body: (usize, usize) },
}

/// The declarations and nested rules of the block `start..end` (comments already blanked).
pub(crate) fn split_body(b: &[u8], start: usize, end: usize) -> Vec<BodyItem> {
    let parser = CssParser::new(b);
    let mut out = Vec::new();
    let mut i = start;
    let mut item = start;
    let mut depth = 0i32;
    let mut quote = 0u8;
    let push_decl = |out: &mut Vec<BodyItem>, s: usize, e: usize| {
        if s < e && b[s..e].iter().any(|c| !c.is_ascii_whitespace()) {
            out.push(BodyItem::Decl(s, e));
        }
    };
    while i < end {
        let c = b[i];
        if quote != 0 {
            if c == b'\\' {
                i += 2;
                continue;
            }
            if c == quote {
                quote = 0;
            }
            i += 1;
            continue;
        }
        match c {
            b'\\' => {
                i += 2;
                continue;
            }
            b'"' | b'\'' => quote = c,
            b'(' | b'[' => depth += 1,
            b')' | b']' => depth = (depth - 1).max(0),
            b';' if depth == 0 => {
                push_decl(&mut out, item, i);
                item = i + 1;
            }
            b'{' if depth == 0 => {
                // A custom property's value may hold a block (`--x: { a: b }`): a declaration.
                let head = String::from_utf8_lossy(&b[item..i]);
                let head = head.trim_start();
                let close = parser.matching_brace(i, end).min(end);
                if head.starts_with("--") && head.contains(':') {
                    i = (close + 1).min(end);
                    continue;
                }
                out.push(BodyItem::Rule { prelude: (item, i), body: (i + 1, close) });
                i = (close + 1).min(end);
                item = i;
                continue;
            }
            _ => {}
        }
        i += 1;
    }
    push_decl(&mut out, item.min(end), end.min(b.len()));
    out
}

/// Whether the block `start..end` holds a nested rule.
pub(crate) fn has_nested_rule(b: &[u8], start: usize, end: usize) -> bool {
    b[start..end].contains(&b'{') && split_body(b, start, end).iter().any(|i| matches!(i, BodyItem::Rule { .. }))
}

/// Top-level parts of a selector list (split at commas outside parentheses, brackets, quotes).
fn split_list(s: &str) -> Vec<String> {
    crate::text::split_top_level(s, b',').into_iter().map(|p| crate::text::trim(&p).to_owned()).filter(|p| !p.is_empty()).collect()
}

/// `sel` is one compound selector (no combinator outside parentheses / brackets).
fn is_compound(sel: &str) -> bool {
    let (mut depth, mut quote) = (0i32, 0u8);
    let b = sel.as_bytes();
    let mut i = 0;
    while i < b.len() {
        let c = b[i];
        if quote != 0 {
            if c == b'\\' {
                i += 1;
            } else if c == quote {
                quote = 0;
            }
        } else {
            match c {
                b'\\' => i += 1,
                b'"' | b'\'' => quote = c,
                b'(' | b'[' => depth += 1,
                b')' | b']' => depth -= 1,
                b' ' | b'\t' | b'\n' | b'\r' | b'>' | b'+' | b'~' if depth == 0 => return false,
                _ => {}
            }
        }
        i += 1;
    }
    true
}

/// A nested selector list resolved against its parent's (already resolved) selector list.
pub fn nest_selector(parent: &str, child: &str) -> String {
    let parents = split_list(parent);
    let simple = parents.len() == 1 && is_compound(&parents[0]);
    let wrapped = if parents.len() == 1 && simple { parents[0].clone() } else { format!(":is({})", parents.join(", ")) };
    split_list(child)
        .iter()
        .map(|c| {
            if !c.contains('&') {
                return format!("{wrapped} {c}");
            }
            // `&` at the start of a compound takes the parent as is; elsewhere (`.x&`) the
            // parent's compound would merge into the text, so it is wrapped.
            let b = c.as_bytes();
            let mut out = String::with_capacity(c.len() + parent.len());
            let (mut quote, mut bracket) = (0u8, 0i32);
            let mut i = 0;
            while i < b.len() {
                let ch = b[i];
                if quote != 0 {
                    if ch == quote {
                        quote = 0;
                    }
                } else if ch == b'"' || ch == b'\'' {
                    quote = ch;
                } else if ch == b'[' {
                    bracket += 1;
                } else if ch == b']' {
                    bracket -= 1;
                } else if ch == b'\\' && i + 1 < b.len() {
                    out.push_str(&c[i..i + 2]);
                    i += 2;
                    continue;
                } else if ch == b'&' && bracket == 0 {
                    let at_start = out.is_empty() || out.ends_with([' ', '>', '+', '~', '(', ',']);
                    if simple && !at_start {
                        // `.x&` with a parent compound: `:is()` keeps the two compounds apart.
                        out.push_str(&format!(":is({})", parents[0]));
                    } else {
                        out.push_str(&wrapped);
                    }
                    i += 1;
                    continue;
                }
                out.push(ch as char);
                i += 1;
            }
            out
        })
        .collect::<Vec<_>>()
        .join(", ")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nested_selectors() {
        assert_eq!(nest_selector(".a", "&:hover"), ".a:hover");
        assert_eq!(nest_selector(".a", ".b"), ".a .b");
        assert_eq!(nest_selector(".a", "> .b, + .c"), ".a > .b, .a + .c");
        assert_eq!(nest_selector(".a .b", "&:hover"), ":is(.a .b):hover");
        assert_eq!(nest_selector(".a, .b", "& .c"), ":is(.a, .b) .c");
        assert_eq!(nest_selector("div", ".x&"), ".x:is(div)");
        assert_eq!(nest_selector(".a", ".x &"), ".x .a");
        assert_eq!(nest_selector(".a", "[data-x='&'] &"), "[data-x='&'] .a");
    }

    #[test]
    fn body_items() {
        let css = b"color: red; &:hover { color: blue } @media (x) { color: green; } margin: 0";
        let items = split_body(css, 0, css.len());
        assert_eq!(items.len(), 4);
        assert!(matches!(items[0], BodyItem::Decl(0, 10)));
        assert!(matches!(items[1], BodyItem::Rule { .. }));
        assert!(matches!(items[2], BodyItem::Rule { .. }));
        assert!(matches!(items[3], BodyItem::Decl(..)));
    }
}
