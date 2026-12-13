//! CSS `font-synthesis` (Fonts 4): the shorthand and its `-weight` / `-style` longhands, inherited,
//! and kept by the binary form (baked snapshots draw with it).

#[path = "support/mod.rs"]
mod support;

use bake_css::*;
use support::*;

fn synthesis(css: &str) -> (bool, bool) {
    let st = style(css, n("p"));
    (st.font_synthesis_weight, st.font_synthesis_style)
}

#[test]
fn shorthand_and_longhands() {
    assert_eq!(synthesis(""), (true, true));
    assert_eq!(synthesis("p { font-synthesis: none }"), (false, false));
    assert_eq!(synthesis("p { font-synthesis: weight }"), (true, false));
    assert_eq!(synthesis("p { font-synthesis: style small-caps }"), (false, true));
    assert_eq!(synthesis("p { font-synthesis: weight style }"), (true, true));
    assert_eq!(synthesis("p { font-synthesis-weight: none }"), (false, true));
    assert_eq!(synthesis("p { font-synthesis-style: none }"), (true, false));
    // Invalid values are dropped.
    assert_eq!(synthesis("p { font-synthesis: none } p { font-synthesis: bold }"), (false, false));
    assert_eq!(synthesis("p { font-synthesis: none } p { font-synthesis-weight: no }"), (false, false));
    // The parity5 rule: font-synthesis: none !important on every element.
    assert_eq!(synthesis("* { font-synthesis: none !important } p { font-synthesis: weight style }"), (false, false));
}

#[test]
fn inherited() {
    let tree = n("div").key("outer").kids(vec![n("span").key("inner"), n("b").key("reset")]);
    let r = Rendered::new(&["div { font-synthesis: none } b { font-synthesis-weight: initial }"], env_test(), tree);
    assert!(!r.key("inner").font_synthesis_weight && !r.key("inner").font_synthesis_style);
    assert!(r.key("reset").font_synthesis_weight && !r.key("reset").font_synthesis_style);
}

#[test]
fn binary_round_trip() {
    for css in ["p { font-synthesis: none }", "p { font-synthesis: style }", "p { font-synthesis: weight }"] {
        let st = style(css, n("p"));
        let mut w = StyleBinaryWriter::new();
        st.encode_binary(&mut w);
        let back = ComputedStyle::decode_binary(&mut StyleBinaryReader::new(&w.bytes)).expect("decode");
        assert_eq!(back, st, "{css}");
    }
}
