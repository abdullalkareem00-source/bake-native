//! `env(safe-area-inset-*)`: substituted at computed-value time from the resolver's
//! environment, like Chromium; every other variable is rejected by the build-time lint.

mod support;

use bake_css::*;
use support::*;

fn safe_env() -> MediaEnvironment {
    let mut e = env_test();
    e.safe_area = SafeAreaInsets { top: 47.0, right: 13.0, bottom: 34.0, left: 29.0 };
    e
}

#[test]
fn longhands_shorthands_and_calc() {
    let css = ".a {
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  height: calc(env(safe-area-inset-bottom) + 8px);
  width: max(env(safe-area-inset-left), 40px);
  margin-top: calc(-1 * env(safe-area-inset-top));
  top: ENV(safe-area-inset-top);
}";
    let st = style_env(css, n("div").cls("a"), safe_env());
    assert_eq!(st.padding, edges(px(47.0), px(13.0), px(34.0), px(29.0)));
    assert_eq!(st.height, px(42.0));
    assert_eq!(st.width, px(40.0));
    assert_eq!(st.margin.top, px(-47.0));
    assert_eq!(st.top, px(47.0));

    // No safe area (desktop): every inset is 0.
    let st = style_env(css, n("div").cls("a"), env_test());
    assert_eq!(st.padding, Edges::all(px(0.0)));
    assert_eq!(st.height, px(8.0));
}

#[test]
fn fallbacks_and_invalid_names() {
    let css = ".a {
  padding-top: env(safe-area-inset-top, 99px);
  padding-left: env(keyboard-inset-height, 7px);
  padding-right: 5px;
  padding-right: env(nope);
  padding-bottom: env(SAFE-AREA-INSET-BOTTOM, 3px);
}";
    let st = style_env(css, n("div").cls("a"), safe_env());
    // A provided variable ignores its fallback; an unknown one takes it.
    assert_eq!(st.padding.top, px(47.0));
    assert_eq!(st.padding.left, px(7.0));
    // Unknown without fallback: invalid at computed-value time -> unset (padding: 0).
    assert_eq!(st.padding.right, px(0.0));
    // Names are case-sensitive (Chromium).
    assert_eq!(st.padding.bottom, px(3.0));
}

#[test]
fn through_custom_properties_inline_style_and_inheritance() {
    let tree = n("div").cls("p").kids(vec![
        n("span").cls("c").key("c"),
        n("span").key("i").style(vec![("paddingBottom", "calc(env(safe-area-inset-bottom) + 1px)".into())]),
    ]);
    let css = ":root { --safe-top: env(safe-area-inset-top); } .c { padding-top: var(--safe-top); margin-left: var(--x, env(safe-area-inset-left)); }";
    let r = Rendered::new(&[css], safe_env(), tree);
    assert_eq!(r.key("c").padding.top, px(47.0));
    assert_eq!(r.key("c").margin.left, px(29.0));
    assert_eq!(r.key("i").padding.bottom, px(35.0));
}

#[test]
fn keyframes_read_the_insets() {
    let css = "@keyframes up { from { transform: translateY(env(safe-area-inset-bottom)) } to { transform: none } }
.a { animation: up 1s; }";
    let st = style_env(css, n("div").cls("a"), safe_env());
    let frames = &st.motion.animations[0].frames;
    assert_eq!(frames[0].transform, Some(vec![TransformOp::Translate(px(0.0), px(34.0))]), "{frames:?}");
}

fn ids(css: &str) -> Vec<String> {
    lint(css).into_iter().map(|d| d.id.to_owned()).collect()
}

#[test]
fn lint_accepts_the_safe_area_insets() {
    let ok = ".a { padding: env(safe-area-inset-top) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom) env(safe-area-inset-left); }
.b { height: calc(56px + env(safe-area-inset-top)); --t: env(safe-area-inset-top); margin-top: var(--t); }
.c { bottom: max(env(safe-area-inset-bottom), 12px); }";
    assert_eq!(ids(ok), Vec::<String>::new());
}

#[test]
fn lint_rejects_other_env_uses() {
    for bad in [
        ".a { padding-bottom: env(keyboard-inset-height); }",
        ".a { padding-bottom: env(keyboard-inset-height, 0px); }",
        ".a { padding-top: env(titlebar-area-height, 0px); }",
        ".a { width: env(viewport-segment-width 0 0); }",
        ".a { padding-top: env(safe-area-max-inset-top); }",
        ".a { padding-top: env(SAFE-AREA-INSET-TOP); }",
        ".a { padding-top: env(safe-area-inset-top, env(keyboard-inset-height)); }",
        ".a { --k: env(keyboard-inset-height); }",
        "@media (min-height: env(safe-area-inset-top)) { .a { color: red } }",
        "@keyframes k { from { transform: translateY(env(keyboard-inset-height)) } }",
    ] {
        assert_eq!(ids(bad), vec!["css-env".to_owned()], "{bad}");
    }
    // A safe-area inset where a length does not fit is a plain value error.
    assert_eq!(ids(".a { color: env(safe-area-inset-top); }"), vec!["css-value".to_owned()]);
}
