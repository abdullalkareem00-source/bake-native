//! Port of `SelectorTests.swift` (SelectorTests 9 + ParserTests 3 = 12 tests).

use crate::support::*;
use bake_css::*;

fn red() -> Rgba {
    rgb(255.0, 0.0, 0.0)
}

/// Builds <ul class="list"> with five <li class="item iN"> (+ a <p> in the middle) and returns colors.
fn colors(css: &str) -> Vec<Rgba> {
    let items: Vec<N> = (0..5)
        .map(|i| {
            n(if i == 2 { "p" } else { "li" })
                .cls(&format!("item i{i}"))
                .attr("data-k", &format!("v{i} x"))
                .key(&format!("i{i}"))
        })
        .collect();
    let tree = n("ul").cls("list").id("L").kids(items);
    let r = Rendered::new(&[css], env_test(), tree);
    (0..5).map(|i| r.key(&format!("i{i}")).color).collect()
}

fn pattern(css: &str) -> String {
    colors(css).iter().map(|c| if *c == red() { 'R' } else { '.' }).collect()
}

#[test]
fn structural() {
    assert_eq!(pattern("li:first-child { color: red }"), "R....");
    assert_eq!(pattern(".item:last-child { color: red }"), "....R");
    assert_eq!(pattern(".item:nth-child(odd) { color: red }"), "R.R.R");
    assert_eq!(pattern(".item:nth-child(even) { color: red }"), ".R.R.");
    assert_eq!(pattern(".item:nth-child(2n+3) { color: red }"), "..R.R");
    assert_eq!(pattern(".item:nth-child(-n+2) { color: red }"), "RR...");
    assert_eq!(pattern(".item:nth-child(3) { color: red }"), "..R..");
    assert_eq!(pattern(".item:nth-last-child(1) { color: red }"), "....R");
    assert_eq!(pattern("li:nth-of-type(3) { color: red }"), "...R.");
    assert_eq!(pattern("li:first-of-type, p:only-of-type { color: red }"), "R.R..");
    assert_eq!(pattern("li:only-child { color: red }"), ".....");
}

#[test]
fn combinators() {
    assert_eq!(pattern("#L > li { color: red }"), "RR.RR");
    assert_eq!(pattern("ul li { color: red }"), "RR.RR");
    assert_eq!(pattern("section li { color: red }"), ".....");
    assert_eq!(pattern("div li { color: red }"), "RR.RR"); // div#root is an ancestor
    assert_eq!(pattern(".i1 + * { color: red }"), "..R..");
    assert_eq!(pattern("p ~ li { color: red }"), "...RR");
    assert_eq!(pattern("body #root ul.list > .item.i4 { color: red }"), "....R");
    assert_eq!(pattern("html > body > div#root > ul { color: red }"), "RRRRR"); // inherited
}

#[test]
fn attributes_and_negation() {
    assert_eq!(pattern("[data-k] { color: red }"), "RRRRR");
    assert_eq!(pattern("[data-k=\"v1 x\"] { color: red }"), ".R...");
    assert_eq!(pattern("[data-k~=v3] { color: red }"), "...R.");
    assert_eq!(pattern("[data-k^=v4] { color: red }"), "....R");
    assert_eq!(pattern("[data-k$='2 x'] { color: red }"), "..R..");
    assert_eq!(pattern("[data-k*=\"3 \"] { color: red }"), "...R.");
    assert_eq!(pattern("[DATA-K=V0X i] { color: red }"), ".....");
    assert_eq!(pattern("[data-k=\"V0 X\" i] { color: red }"), "R....");
    assert_eq!(pattern("[class|=item] { color: red }"), ".....");
    assert_eq!(pattern(".item:not(.i1, p) { color: red }"), "R..RR");
    assert_eq!(pattern(":is(.i0, .i4) { color: red }"), "R...R");
}

#[test]
fn specificity_of_is_where_not() {
    // :where() adds nothing, so the later plain class rule wins.
    assert_eq!(pattern(":where(#L) .item { color: red } .item { color: blue }"), ".....");
    // :is() takes its most specific argument.
    assert_eq!(pattern(":is(#L, .x) .item { color: red } .list .item { color: blue }"), "RRRRR");
    assert_eq!(pattern(".item:not(#nope) { color: red } .list .item.i0 { color: blue }"), "RRRRR"); // (1,1,0) > (0,3,0)
}

#[test]
fn interaction_states_and_pseudo_elements_never_match() {
    assert_eq!(pattern("li:hover { color: red }"), ".....");
    assert_eq!(pattern(".i0:focus-visible, .i1 { color: red }"), ".R..."); // rest of list still applies
    assert_eq!(pattern("li::before { color: red }"), ".....");
    assert_eq!(pattern("li:after, .i3 { color: red }"), "...R.");
    assert_eq!(pattern("::selection { color: red }"), ".....");
    assert_eq!(pattern("li:active ~ li { color: red }"), ".....");
}

#[test]
fn invalid_selectors_drop_the_rule() {
    assert_eq!(pattern(".i0:bogus, .i1 { color: red }"), ".....");
    assert_eq!(pattern("::-moz-selection, .i1 { color: red }"), ".....");
    assert_eq!(pattern(".i1 >> .x, .i2 { color: red }"), ".....");
    assert_eq!(pattern(":is(.i0, :bogus) { color: red }"), "R...."); // forgiving
}

#[test]
fn escapes_and_case() {
    let node = || n(&"DIV".to_lowercase()).cls("md:p-4 a.b");
    assert_eq!(style(".md\\:p-4 { color: red }", node()).color, red());
    assert_eq!(style(".a\\.b { color: red }", node()).color, red());
    assert_eq!(style("DIV { color: red }", node()).color, red());
    assert_eq!(style("*|div { color: red }", node()).color, red());
}

#[test]
fn any_link_and_form_states() {
    let tree = n("div").kids(vec![
        n("a").key("a"),
        n("a").attr("href", "/x").key("link"),
        n("input").attrs(&[("disabled", ""), ("checked", "")]).key("input"),
    ]);
    let r = Rendered::new(&[":any-link { color: red } input:disabled:checked { color: red }"], env_test(), tree);
    assert_ne!(r.key("a").color, red());
    assert_eq!(r.key("link").color, red());
    assert_eq!(r.key("input").color, red());
}

#[test]
fn root_pseudo() {
    let r = Rendered::new(
        &[":root { --a: 1px } :root div { padding: var(--a) } :root > body { margin: 3px }"],
        env_test(),
        n("div"),
    );
    assert_eq!(r.app().padding.top, px(1.0));
    assert_eq!(r.resolver.body_style().margin.top, px(3.0));
    // Swift: `r.resolver.root.cssID == "root"` (the synthetic root element is internal here).
    assert_eq!(style("#root > div { color: red }", n("div")).color, red());
}

// ParserTests

#[test]
fn comments_strings_and_at_rules() {
    let css = r#"@charset "utf-8";
@import url("foo.css");
/* .a { color: red } */
@font-face { font-family: X; src: url(x.woff) }
@keyframes spin { from { color: red } to { color: blue } }
.a { content: "} .a { color: red }"; color: /* inline */ green; }
@media (min-width: 1px) { .a { width: 1px } @keyframes y { 0% { width: 9px } } }
.b { background: url(data:image/png;base64,AAA=) blue }
.c { color: red;; ; color: blue }
.d {"#;
    let sheet = StyleSheet::new(css);
    assert_eq!(sheet.rule_count(), 4);
    let st = style(css, n("div").cls("a b c"));
    assert_eq!(st.color, rgb(0.0, 0.0, 255.0));
    assert_eq!(st.width, px(1.0));
    assert_eq!(st.background_color, Some(rgb(0.0, 0.0, 255.0)));
    assert_eq!(style(css, n("div").cls("a")).color, rgb(0.0, 128.0, 0.0));
}

#[test]
fn declarations_with_nested_rules_are_skipped() {
    let st = style(".a { color: red; &:hover { color: blue } padding: 1px }", n("div").cls("a"));
    assert_eq!(st.color, rgb(255.0, 0.0, 0.0));
}

#[test]
fn empty_and_garbage() {
    assert_eq!(StyleSheet::new("").rule_count(), 0);
    assert_eq!(StyleSheet::new("}}} {{{ ;;; @media {").rule_count(), 0);
    assert_eq!(StyleSheet::new(".a { }").rule_count(), 0);
    assert_eq!(StyleSheet::new("<!-- .a { color: red } -->").rule_count(), 1);
}

/// What JS sets on html and body (`document.documentElement` / `document.body`): host elements'
/// selectors see their classes and attributes, and the page styles cascade their inline style.
#[test]
fn the_page_elements_js_sets() {
    use std::sync::Arc;
    let css = ".dark .card { color: red } html[data-theme=night] .card { background-color: blue } body.locked { overflow: hidden }";
    let tree = n("div").kids(vec![n("p").cls("card").key("c")]);
    let r = Rendered::new(&[css], env_test(), tree);
    assert_ne!(r.key("c").color, red());
    let (html, body, _) = r.resolver.page_styles();
    assert_eq!(body.overflow_y, CssOverflow::Visible);
    assert_eq!(html, *r.resolver.html_style());

    let page = Page {
        html: PageElement { classes: vec!["dark".into()], attributes: vec![("data-theme".into(), "night".into())], ..Default::default() },
        body: PageElement { style: vec![("overflowY".into(), InlineValue::Str("hidden".into()))], ..Default::default() },
    };
    r.resolver.set_page(Some(Arc::new(page)));
    let (_, body, root) = r.resolver.page_styles();
    assert_eq!(body.overflow_y, CssOverflow::Hidden, "body's inline style");
    let card = r.resolver.resolve(&r.tree.node(r.tree.by_key("c")), None::<&[(&str, InlineValue)]>, Some(&root));
    assert_eq!(card.color, red(), "html's class in the card's ancestor chain");
    assert_eq!(card.background_color, Some(rgb(0.0, 0.0, 255.0)), "html's attribute");

    let locked = Page { body: PageElement { classes: vec!["locked".into()], ..Default::default() }, ..Default::default() };
    r.resolver.set_page(Some(Arc::new(locked)));
    assert_eq!(r.resolver.page_styles().1.overflow_y, CssOverflow::Hidden, "body's class");
    r.resolver.set_page(None);
    assert_eq!(r.resolver.page_styles().1.overflow_y, CssOverflow::Visible);
}

/// `ul.list` > `li.i0` (> `span#x.on`), `li.i1` (> `div` > `span.on`), `p.i2`, `li.i3`, `li.i4`.
fn has_pattern(css: &str) -> String {
    let items: Vec<N> = (0..5)
        .map(|i| {
            let item = n(if i == 2 { "p" } else { "li" }).cls(&format!("item i{i}")).key(&format!("i{i}"));
            match i {
                0 => item.kids(vec![n("span").id("x").cls("on")]),
                1 => item.kids(vec![n("div").kids(vec![n("span").cls("on")])]),
                _ => item,
            }
        })
        .collect();
    let r = Rendered::new(&[css], env_test(), n("ul").cls("list").kids(items));
    (0..5).map(|i| if r.key(&format!("i{i}")).color == red() { 'R' } else { '.' }).collect()
}

#[test]
fn has_matches_what_its_relative_selectors_reach() {
    assert_eq!(has_pattern(".item:has(.on) { color: red }"), "RR...");
    assert_eq!(has_pattern(".item:has(> .on) { color: red }"), "R....");
    assert_eq!(has_pattern(".item:has(+ p) { color: red }"), ".R...");
    assert_eq!(has_pattern(".item:has(~ p) { color: red }"), "RR...");
    assert_eq!(has_pattern(".item:has(+ .i3, > .on) { color: red }"), "R.R..");
    assert_eq!(has_pattern(".item:not(:has(.on)) { color: red }"), "..RRR");
    assert_eq!(has_pattern(".list:has(.on) .item { color: red }"), "RRRRR");
    assert_eq!(has_pattern(".list:has(> .on) .item { color: red }"), ".....");
    assert_eq!(has_pattern(".item:has(.missing) { color: red }"), ".....");
}

#[test]
fn has_takes_its_most_specific_argument_and_rejects_nesting() {
    // (1,2,0) beats (0,3,0).
    assert_eq!(has_pattern(".list:has(.on, #x) .item { color: red } .list .item.i0 { color: blue }"), "RRRRR");
    assert_eq!(has_pattern(".list:has(.on) .item { color: red } .list .item.i0 { color: blue }"), ".RRRR");
    // Invalid in Chromium: the whole rule is dropped.
    assert_eq!(has_pattern(".item:has(.x:has(.on)), .i3 { color: red }"), ".....");
    assert_eq!(has_pattern(".item:has(::before), .i3 { color: red }"), ".....");
    assert_eq!(has_pattern(".item:has(), .i3 { color: red }"), ".....");
}
