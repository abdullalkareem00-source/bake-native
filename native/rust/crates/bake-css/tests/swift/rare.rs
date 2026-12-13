//! Rare property groups ([`bake_css::Rare`]): null while every field is initial, by-value
//! equality, and nothing left allocated by a declaration that a later one resets.

use crate::support::*;
use bake_css::*;

#[test]
fn a_plain_element_holds_no_group() {
    let s = style("div { color: red; width: 10px }", n("div"));
    assert!(s.c1.is_initial_ptr());
    assert_eq!(s.c1.word_break, CssWordBreak::Normal);
    assert!(s.rare_normalized());
}

#[test]
fn a_set_field_allocates_and_a_reset_drops_the_group() {
    let set = style("div { word-break: break-all }", n("div"));
    assert!(!set.c1.is_initial_ptr());
    assert_eq!(set.c1.word_break, CssWordBreak::BreakAll);
    // A later declaration back to the initial value: the cascade ends with no group.
    for css in [
        "div { word-break: break-all } div { word-break: normal }",
        "div { pointer-events: none; aspect-ratio: 2 } div { pointer-events: auto; aspect-ratio: auto }",
        "div { touch-action: none } div { touch-action: initial }",
    ] {
        let s = style(css, n("div"));
        assert!(s.c1.is_initial_ptr(), "{css}");
        assert!(s.rare_normalized(), "{css}");
        assert!(s.c1 == ComputedStyle::default().c1, "{css}");
    }
}

#[test]
fn inherited_fields_reach_the_child_and_an_initial_child_holds_none() {
    let tree = || n("div").key("p").kids(vec![n("span").key("c")]);
    let child = style_in("div { word-break: break-all }", tree(), "c");
    assert_eq!(child.c1.word_break, CssWordBreak::BreakAll);
    let reset = style_in("div { word-break: break-all } span { word-break: normal }", tree(), "c");
    assert!(reset.c1.is_initial_ptr());
    assert!(reset.rare_normalized());
}

#[test]
fn equality_is_by_value_and_normalize_drops_an_initial_group() {
    let plain = ComputedStyle::default();
    let mut written = ComputedStyle::default();
    written.c1.write().word_break = CssWordBreak::Normal; // allocated, still initial
    assert!(!written.c1.is_initial_ptr());
    assert_eq!(written, plain);
    assert!(!written.rare_normalized());
    written.normalize_rare();
    assert!(written.c1.is_initial_ptr());
    // rare_set! does not allocate for the value the group already has.
    let mut s = ComputedStyle::default();
    rare_set!(s.c1, word_break, CssWordBreak::Normal);
    assert!(s.c1.is_initial_ptr());
    rare_set!(s.c1, word_break, CssWordBreak::KeepAll);
    assert_eq!(s.c1.word_break, CssWordBreak::KeepAll);
    assert_ne!(s, plain);
    // A clone shares the group until one of them writes.
    let mut t = s.clone();
    rare_set!(t.c1, line_clamp, Some(2));
    assert_eq!((s.c1.line_clamp, t.c1.line_clamp), (None, Some(2)));
}

#[test]
fn the_binary_codec_keeps_groups_null_or_set() {
    let roundtrip = |s: &ComputedStyle| {
        let mut w = StyleBinaryWriter::new();
        s.encode_binary(&mut w);
        let mut r = StyleBinaryReader::new(&w.bytes);
        ComputedStyle::decode_binary(&mut r).expect("decode")
    };
    let plain = roundtrip(&style("div { color: red }", n("div")));
    assert!(plain.c1.is_initial_ptr() && plain.rare_normalized());
    let set = style("div { overflow-wrap: anywhere; position-anchor: --a; -webkit-line-clamp: 3 }", n("div"));
    let back = roundtrip(&set);
    assert_eq!(back, set);
    assert!(!back.c1.is_initial_ptr() && back.rare_normalized());
}
