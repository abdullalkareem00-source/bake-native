//! When a line fits, as LayoutNG decides it: each text node's piece of the line is as wide as its
//! advance rounded up to the layout unit (`ShapeResult::SnappedWidth`), and the pieces' sum may
//! pass the available width by one layout unit (`LineBreaker::AvailableWidthToFit`). The narrowest
//! width a line fits is Σ ceil(piece) − 1/64 (Chromium 159: 1,200 lines of 1–6 pieces, element
//! and text node pieces, eight faces, 11–28 px).

use std::sync::Arc;

use bake_text::inline::{InlineItem, InlineParagraph};
use bake_text::*;

/// 0.5em advances at 10.015625 px: 5.0078125 px a character, half a layout unit past one.
fn style() -> TextStyle {
    TextStyle { font_size: 10.015625, ..Default::default() }
}

/// "aa " + "bb " + "c": 15.0234375 + 15.0234375 + 5.0078125 = 35.0546875 px of advances; rounded
/// up per piece 35.078125, so the line fits from 35.0625 (floored per piece it was 35.03125).
const PIECES: [&str; 3] = ["aa ", "bb ", "c"];

fn plain() -> TextLayout {
    let runs = PIECES.iter().map(|t| TextRun::new(*t, style())).collect();
    TextLayout::new(Arc::new(FixedBackend), runs, BlockStyle { text: style(), ..Default::default() })
}

fn inline() -> InlineParagraph {
    let items = PIECES.iter().map(|t| InlineItem::Text { text: t.to_string(), style: style(), parent: None, nowrap: false }).collect();
    InlineParagraph::new(Arc::new(FixedBackend), items, Vec::new(), BlockStyle { text: style(), ..Default::default() })
}

#[test]
fn pieces_round_up_and_the_line_may_pass_by_one_layout_unit() {
    let (p, i) = (plain(), inline());
    for (w, lines) in [(35.0625, 1), (35.078125, 1), (35.0546875, 2), (35.046875, 2), (35.03125, 2)] {
        assert_eq!(p.lines(Some(w)).len(), lines, "text runs at {w}");
        assert_eq!(i.layout(Some(w), &[]).lines.len(), lines, "inline items at {w}");
    }
}

#[test]
fn one_piece_fits_up_to_one_layout_unit_past_the_width() {
    // "aaa a": 25.0390625 px, 25.046875 rounded up: fits at 25.03125 (past the advances), not at
    // 25.015625.
    let t = TextLayout::new(Arc::new(FixedBackend), vec![TextRun::new("aaa a", style())], BlockStyle { text: style(), ..Default::default() });
    assert_eq!(t.lines(Some(25.03125)).len(), 1);
    assert_eq!(t.lines(Some(25.015625)).len(), 2);
}

#[test]
fn max_content_is_wide_enough_for_its_own_line() {
    let p = plain();
    let (w, _) = p.measure(None);
    assert_eq!(w, 35.078125);
    assert_eq!(p.lines(Some(w)).len(), 1);
    assert_eq!(p.min_content_width(), 10.015625);
    let i = inline();
    let w = i.intrinsic_width(false, &[]);
    assert_eq!(w, 35.078125);
    assert_eq!(i.layout(Some(w), &[]).lines.len(), 1);
}
