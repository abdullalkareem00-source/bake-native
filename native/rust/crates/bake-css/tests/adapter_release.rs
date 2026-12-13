//! What the React adapter hands the style engine from a release bundle. The adapter checks a
//! style value only while the build renders the first screen and in a `bake dev` bundle
//! (`packages/react/src/checked.js`). On a device a `View` or `Text` can carry a value no stylesheet
//! could: a word where a length belongs, `NaNrem` from a font size that is no number, a number
//! out of a property's range. Each such declaration is ignored, as CSS ignores a declaration it
//! cannot read, and the element has the style it has without it.
//! `packages/react/src/primitives.release.test.ts` has the adapter's side.

#[path = "support/mod.rs"]
mod support;

use bake_css::*;
use support::*;

const DEFAULTS: &str = include_str!("../../../../../packages/react/src/primitives.css");
const APP: &str = ".card { width: 200px; color: blue } .title { font-size: 20px; line-height: 30px }";

fn styled(tag: &str, class: &str, inline: Vec<(&str, InlineValue)>) -> ComputedStyle {
    let tree = n("div").kids(vec![n(tag).cls(class).style(inline).key("it")]);
    Rendered::new(&[DEFAULTS, APP], env_test(), tree).key("it").clone()
}

#[test]
fn a_view_ignores_a_declaration_the_engine_cannot_read() {
    let plain = styled("bake-container", "card", vec![("height", num(40.0))]);
    assert_eq!(plain.width, px(200.0));
    assert_eq!(plain.flex_direction, CssFlexDirection::Column);
    for (name, value) in [
        ("width", s("wide")),
        ("minWidth", s("10 px")),
        ("maxHeight", num(-4.0)),
        ("paddingTop", num(-4.0)),
        ("marginTop", s("wide")),
        ("top", s("up")),
        // `NaN` reaches the engine as no value: the batch writes it as null.
        ("borderWidth", InlineValue::Null),
        ("borderWidth", num(f64::NAN)),
        ("borderRadius", num(f64::INFINITY)),
        ("borderStyle", s("wavy")),
        ("opacity", s("faint")),
        ("zIndex", num(1.5)),
        ("flexGrow", num(-1.0)),
        ("flexBasis", s("wide")),
        ("gap", num(-2.0)),
        ("backgroundColor", s("no-color")),
        ("borderColor", s("rgb(1, 2)")),
        ("transform", s("spin(3)")),
        ("display", s("sideways")),
        ("position", s("floating")),
        ("flexDirection", s("diagonal")),
        ("alignItems", s("middle")),
        ("justifyContent", s("spread")),
        ("flexWrap", s("maybe")),
        ("overflow", s("spill")),
    ] {
        let view = styled("bake-container", "card", vec![("height", num(40.0)), (name, value.clone())]);
        assert_eq!(view, plain, "{name}: {value:?}");
    }
}

#[test]
fn a_text_ignores_a_declaration_the_engine_cannot_read() {
    let plain = styled("bake-text", "title", vec![("fontWeight", s("bold"))]);
    assert_eq!(plain.font_size, 20.0, "the class rule wins over the adapter's default");
    for (name, value) in [
        // The adapter writes a font size and a line height in rem: `'big' / 16 + 'rem'`.
        ("fontSize", s("NaNrem")),
        ("lineHeight", s("NaNrem")),
        ("fontWeight", s("heavy")),
        ("fontStyle", s("slanted-ish")),
        ("fontFamily", InlineValue::Null),
        ("letterSpacing", s("wide")),
        ("textAlign", s("middle")),
        ("color", s("no-color")),
    ] {
        let text = styled("bake-text", "title", vec![(name, value.clone()), ("fontWeight", s("bold"))]);
        assert_eq!(text, plain, "{name}: {value:?}");
    }
}

#[test]
fn a_value_css_reads_applies_though_the_adapter_would_refuse_it_in_dev() {
    // Not every value the adapter refuses is one CSS drops: these are CSS, so they apply.
    let view = styled("bake-container", "card", vec![("opacity", num(7.0)), ("width", s("50%")), ("zIndex", s("3"))]);
    assert_eq!(view.opacity, 1.0);
    assert_eq!(view.width, pct(50.0));
    let text = styled("bake-text", "title", vec![("fontSize", s("24px")), ("textAlign", s("end"))]);
    assert_eq!(text.font_size, 24.0);
}
