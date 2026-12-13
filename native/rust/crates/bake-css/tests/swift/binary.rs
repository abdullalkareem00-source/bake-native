//! Port of `StyleBinaryTests.swift` (4 tests): `ComputedStyle` binary form round-trips every field.

use std::collections::HashMap;
use std::sync::Arc;

use crate::support::*;
use bake_css::*;

fn round_trip(st: &ComputedStyle) -> ComputedStyle {
    let mut w = StyleBinaryWriter::new();
    st.encode_binary(&mut w);
    let mut r = StyleBinaryReader::new(&w.bytes);
    let back = ComputedStyle::decode_binary(&mut r).expect("decode");
    assert_eq!(r.offset, w.bytes.len());
    back
}

#[test]
fn initial_style_is_one_byte() {
    let mut w = StyleBinaryWriter::new();
    ComputedStyle::default().encode_binary(&mut w);
    assert_eq!(w.bytes, vec![0xFF]);
    assert_eq!(round_trip(&ComputedStyle::default()), ComputedStyle::default());
}

#[test]
fn cascaded_styles_round_trip() {
    let css = include_str!("../golden/binary-light.css");
    for e in [env_test(), MediaEnvironment::new(ColorScheme::Dark, 390.0, 844.0)] {
        let st = style_env(css, n("div"), e);
        assert_eq!(round_trip(&st), st);
    }
    let mono = style("code { font-family: monospace; font-size: small }", n("code"));
    assert_eq!(round_trip(&mono), mono);
}

#[test]
fn edge_values_round_trip() {
    use GridTrack as G;
    let mut st = ComputedStyle::default();
    st.grid.write().grid_template_rows = vec![
        G::Minmax(Box::new(G::Length(Length::Calc { px: 4.0, percent: 50.0 })), Box::new(G::Fr(1.0))),
        G::FitContent(pct(20.0)),
        G::RepeatCount(2, vec![G::MinContent, G::MaxContent]),
        G::RepeatAutoFill(vec![G::Auto]),
    ];
    bake_css::rare_set!(st.grid, grid_row, CssGridPlacement::new(CssGridLine::Line(-1), CssGridLine::Span(2)));
    st.line_height = CssLineHeight::Factor(1.25);
    st.flex_basis = CssFlexBasis::Content;
    bake_css::rare_set!(st.bg, background_image, Some("linear-gradient(red, blue)".to_owned()));
    bake_css::rare_set!(st.svg, fill, None);
    bake_css::rare_set!(st.svg, stroke, Some(Rgba::new(0.1, 0.2, 0.3, 0.4)));
    st.custom_properties = Arc::new(HashMap::from([
        ("--a".to_owned(), "1px".to_owned()),
        ("--b".to_owned(), "héllo, wörld".to_owned()),
    ]));
    st.declared = HashMap::from([("appearance".to_owned(), "none".to_owned())]).into();
    st.font_size_keyword_factor = None;
    st.border_style = Edges::new("solid".to_owned(), "none".to_owned(), "dotted".to_owned(), "double".to_owned());
    assert_eq!(round_trip(&st), st);
}

#[test]
fn truncated_input_throws() {
    let mut st = ComputedStyle::default();
    st.font_family = Arc::new(fam(&["Inter", "system-ui"]));
    let mut w = StyleBinaryWriter::new();
    st.encode_binary(&mut w);
    for cut in [1, 3, w.bytes.len() - 1] {
        let mut r = StyleBinaryReader::new(&w.bytes[..cut]);
        assert!(ComputedStyle::decode_binary(&mut r).is_err());
    }
}
