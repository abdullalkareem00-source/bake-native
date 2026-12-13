//! The table properties and user-agent rules the core's table layout reads, with Chromium 159's
//! computed values (`getComputedStyle`).

#[path = "support/mod.rs"]
mod support;

use bake_css::*;
use support::*;

/// `border-collapse` and `caption-side` are inherited keywords (initial `separate` and `top`);
/// Tailwind's preflight and `caption-bottom` set them on the table, and every part inherits them.
#[test]
fn border_collapse_and_caption_side_inherit() {
    let css = "table { border-collapse: collapse } .cb { caption-side: bottom }";
    let tree = n("table").cls("cb").key("t").kids(vec![
        n("caption").key("cap"),
        n("tbody").key("b").kids(vec![n("tr").key("r").kids(vec![n("td").key("c")])]),
    ]);
    let r = Rendered::new(&[css], env_test(), tree);
    for k in ["t", "cap", "b", "r", "c"] {
        assert_eq!(r.key(k).c1.border_collapse, CssBorderCollapse::Collapse, "{k}");
        assert_eq!(r.key(k).c1.caption_side, CssCaptionSide::Bottom, "{k}");
    }
    let plain = style("", n("table"));
    assert_eq!(plain.c1.border_collapse, CssBorderCollapse::Separate);
    assert_eq!(plain.c1.caption_side, CssCaptionSide::Top);
    assert_eq!(style(".x { border-collapse: separate }", n("table").cls("x")).c1.border_collapse, CssBorderCollapse::Separate);
}

/// Chromium's html.css: `thead, tbody, tfoot { vertical-align: middle }`, `tr, td, th {
/// vertical-align: inherit }` and `td, th { padding: 1px }`.
#[test]
fn user_agent_cells_are_middle_aligned_with_1px_padding() {
    let tree = n("table").key("t").kids(vec![n("tbody").key("b").kids(vec![n("tr").key("r").kids(vec![
        n("td").key("td"),
        n("th").key("th"),
    ])])]);
    let r = Rendered::new(&[""], env_test(), tree);
    assert_eq!(r.key("t").vertical_align, CssVerticalAlign::Baseline);
    for k in ["b", "r", "td", "th"] {
        assert_eq!(r.key(k).vertical_align, CssVerticalAlign::Middle, "{k}");
    }
    assert_eq!(r.key("td").padding.top, Length::Px(1.0));
    assert_eq!(r.key("th").padding.left, Length::Px(1.0));
    assert_eq!(r.key("r").padding.top, Length::Px(0.0));
    // An author's `align-top` on the cell wins; a row's value reaches its cells.
    let tree = n("tbody").kids(vec![n("tr").cls("top").key("r").kids(vec![n("td").key("a"), n("td").cls("bottom").key("b")])]);
    let r = Rendered::new(&[".top { vertical-align: top } .bottom { vertical-align: bottom }"], env_test(), tree);
    assert_eq!(r.key("a").vertical_align, CssVerticalAlign::Top);
    assert_eq!(r.key("b").vertical_align, CssVerticalAlign::Bottom);
}
