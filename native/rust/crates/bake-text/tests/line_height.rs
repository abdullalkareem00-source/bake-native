//! The used `line-height` is Blink's LayoutUnit (1/64 px), measured with Chromium 159
//! (`getBoundingClientRect` heights of one-line boxes).

use bake_text::LineHeight;

#[test]
fn used_line_height_is_a_layout_unit() {
    // A factor floors: 13px * 1.4 -> 18.1875 (not 18.2), 17px * 1.3 -> 22.09375, 15px * 1.4 -> 21.
    assert_eq!(LineHeight::Factor(1.4).used(13.0), Some(18.1875));
    assert_eq!(LineHeight::Factor(1.3).used(17.0), Some(22.09375));
    assert_eq!(LineHeight::Factor(1.4).used(15.0), Some(21.0));
    // Float math first: 20px * 1.15 is 23 (f64 gives 22.999999999999996, floored to 22.984375).
    assert_eq!(LineHeight::Factor(1.15).used(20.0), Some(23.0));
    // The font size is a LayoutUnit first: 0.82rem = 13.12px -> 13.125, * 1.4 = 18.375.
    assert_eq!(LineHeight::Factor(1.4).used(13.12), Some(18.375));
    // A length rounds: 18.2px -> 18.203125, 18.19px -> 18.1875, 17.01px -> 17.015625.
    assert_eq!(LineHeight::Px(18.2).used(13.0), Some(18.203125));
    assert_eq!(LineHeight::Px(18.19).used(13.0), Some(18.1875));
    assert_eq!(LineHeight::Px(17.01).used(13.0), Some(17.015625));
    assert_eq!(LineHeight::Px(21.0).used(13.0), Some(21.0));
    assert_eq!(LineHeight::Normal.used(13.0), None);
}
