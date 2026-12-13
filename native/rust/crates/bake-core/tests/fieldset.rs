//! `<fieldset>` and its rendered legend, against Chromium 159.
//!
//! Chromium lays a fieldset out as its border box around two boxes: the rendered legend (the
//! first `<legend>` child that is in flow) and an anonymous content box that holds the other
//! children and takes the fieldset's `display`, `gap`, flex and grid properties. So the legend is
//! never a flex or grid item of the fieldset: it sits at the top (its `margin-top` is ignored),
//! shrinks to fit, is placed by its inline margins, and the content box starts below its margin
//! box plus the fieldset's `padding-top`; the content box fills a fixed height.
//!
//! Every rect is Chromium's for the same markup (Playwright, `getBoundingClientRect`), with the
//! reset Tailwind's preflight applies (`* { margin: 0; padding: 0; border: 0 solid }`) except in
//! the user-agent case. Boxes are fixed-size `display: block` divs, so no font is involved.
#![allow(unsafe_op_in_unsafe_fn)]

use std::ffi::c_void;
use std::sync::atomic::{AtomicUsize, Ordering};

use bake_core::doc::{Doc, HostCallbacks};
use bake_core::node::Node;
use bake_core::style::Frame;
use bake_core::tags::Tag;

static NEXT_VIEW: AtomicUsize = AtomicUsize::new(16);

unsafe extern "C" fn create_view(_ctx: *mut c_void, _kind: u32) -> *mut c_void {
    NEXT_VIEW.fetch_add(16, Ordering::Relaxed) as *mut c_void
}

const RESET: &str = "html, body { margin: 0; } * { margin: 0; padding: 0; border: 0 solid; }";

fn legend() -> Tag {
    Tag::from_name("legend").expect("the core has a <legend> tag")
}

unsafe fn doc_with(css: &str) -> Box<Doc> {
    let mut doc = Doc::new(HostCallbacks { create_view: Some(create_view), ..HostCallbacks::default() }, std::ptr::null_mut());
    doc.load_stylesheet(css);
    doc
}

unsafe fn el(doc: &mut Doc, parent: *mut Node, tag: Tag, class: &str) -> *mut Node {
    let n = doc.create_node(tag);
    if !class.is_empty() {
        doc.set_class_list(n, class);
    }
    doc.insert_node(parent, n, std::ptr::null_mut());
    n
}

/// A `<legend class=…>` holding one fixed-size block (`box`).
unsafe fn legend_with(doc: &mut Doc, parent: *mut Node, class: &str, inner: &str) -> *mut Node {
    let l = el(doc, parent, legend(), class);
    el(doc, l, Tag::Div, inner);
    l
}

/// `n`'s border box in the coordinates of `ancestor`'s border box.
unsafe fn rect_in(n: *mut Node, ancestor: *mut Node) -> [f32; 4] {
    let f: Frame = (*n).applied.frame.unwrap();
    let (mut x, mut y) = (f.x, f.y);
    let mut p = (*n).parent;
    while p != ancestor {
        let pf = (*p).applied.frame.unwrap();
        x += pf.x;
        y += pf.y;
        p = (*p).parent;
    }
    [x, y, f.w, f.h]
}

#[track_caller]
fn assert_rect(got: [f32; 4], chromium: [f32; 4]) {
    for i in 0..4 {
        assert!((got[i] - chromium[i]).abs() <= 1.0 / 64.0, "rect {got:?}, Chromium {chromium:?}");
    }
}

/// shadcn's FieldSet: `flex flex-col gap-4`, a `mb-1.5` legend, then a description with
/// `-mt-1.5`. The legend is no flex item, so no gap follows it: the description starts at the
/// legend's bottom (18 + 6 - 6), not 16px further down.
#[test]
fn shadcn_field_set_legend_is_outside_the_flex_gap() {
    unsafe {
        let mut doc = doc_with(&format!(
            "{RESET} .fs {{ display: flex; flex-direction: column; gap: 16px; width: 300px; }}
             .lg {{ margin-bottom: 6px; }} .box {{ display: block; width: 45px; height: 18px; }}
             .d {{ margin-top: -6px; height: 16px; }} .g {{ height: 40px; }}"
        ));
        let root = doc.root;
        let fs = el(&mut doc, root, Tag::Fieldset, "fs");
        let lg = legend_with(&mut doc, fs, "lg", "box");
        let d = el(&mut doc, fs, Tag::P, "d");
        let g = el(&mut doc, fs, Tag::Div, "g");
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(fs, root), [0.0, 0.0, 300.0, 90.0]);
        assert_rect(rect_in(lg, fs), [0.0, 0.0, 45.0, 18.0]);
        assert_rect(rect_in(d, fs), [0.0, 18.0, 300.0, 16.0]);
        assert_rect(rect_in(g, fs), [0.0, 50.0, 300.0, 40.0]);
    }
}

/// Padding, `box-sizing: border-box` and a fixed height: the legend ignores its margin-top, is
/// placed by its margin-left inside the padding, and the content box (with the flex gap) fills
/// the height left below the legend.
#[test]
fn legend_ignores_margin_top_and_the_content_box_fills_a_fixed_height() {
    unsafe {
        let mut doc = doc_with(&format!(
            "{RESET} .fs {{ display: flex; flex-direction: column; gap: 16px; width: 300px; padding: 10px 20px 5px 30px;
               height: 100px; box-sizing: border-box; }}
             .lg {{ margin: 3px 4px 6px 7px; padding: 1px; }} .box {{ display: block; width: 40px; height: 18px; }}
             .a {{ height: 10px; }} .b {{ flex: 1; }}"
        ));
        let root = doc.root;
        let fs = el(&mut doc, root, Tag::Fieldset, "fs");
        let lg = legend_with(&mut doc, fs, "lg", "box");
        let a = el(&mut doc, fs, Tag::Div, "a");
        let b = el(&mut doc, fs, Tag::Div, "b");
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(fs, root), [0.0, 0.0, 300.0, 100.0]);
        assert_rect(rect_in(lg, fs), [37.0, 0.0, 42.0, 20.0]);
        assert_rect(rect_in(a, fs), [30.0, 36.0, 250.0, 10.0]);
        assert_rect(rect_in(b, fs), [30.0, 62.0, 250.0, 33.0]);
    }
}

/// `box-sizing: content-box`: the fixed height is the content height, the legend inside it.
#[test]
fn content_box_height_holds_the_legend() {
    unsafe {
        let mut doc = doc_with(&format!(
            "{RESET} .fs {{ display: flex; width: 300px; padding: 10px 20px 5px 30px; height: 100px; }}
             .box {{ display: block; width: 45px; height: 18px; }} .a {{ height: 10px; width: 9px; }}"
        ));
        let root = doc.root;
        let fs = el(&mut doc, root, Tag::Fieldset, "fs");
        let lg = legend_with(&mut doc, fs, "", "box");
        let a = el(&mut doc, fs, Tag::Div, "a");
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(fs, root), [0.0, 0.0, 350.0, 115.0]);
        assert_rect(rect_in(lg, fs), [30.0, 0.0, 45.0, 18.0]);
        assert_rect(rect_in(a, fs), [30.0, 28.0, 9.0, 10.0]);
    }
}

/// A fieldset that shrinks to fit (a flex item) is as wide as the wider of its legend and its
/// content.
#[test]
fn shrink_to_fit_fieldset_is_as_wide_as_its_legend() {
    unsafe {
        let mut doc = doc_with(&format!(
            "{RESET} .row {{ display: flex; }} .box {{ display: block; width: 160px; height: 18px; }}
             .a {{ width: 20px; height: 18px; }}"
        ));
        let root = doc.root;
        let row = el(&mut doc, root, Tag::Div, "row");
        let fs = el(&mut doc, row, Tag::Fieldset, "");
        let lg = legend_with(&mut doc, fs, "", "box");
        let a = el(&mut doc, fs, Tag::Div, "a");
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(fs, root), [0.0, 0.0, 160.0, 36.0]);
        assert_rect(rect_in(lg, fs), [0.0, 0.0, 160.0, 18.0]);
        assert_rect(rect_in(a, fs), [0.0, 18.0, 20.0, 18.0]);
    }
}

/// The rendered legend is the first `<legend>` child, wherever it is: a later legend is an
/// ordinary (stretched) flex item of the content box.
#[test]
fn only_the_first_legend_child_is_rendered_as_the_legend() {
    unsafe {
        let mut doc = doc_with(&format!(
            "{RESET} .fs {{ width: 300px; display: flex; flex-direction: column; gap: 10px; }}
             .box {{ display: block; width: 27px; height: 18px; }} .a {{ height: 18px; }}"
        ));
        let root = doc.root;
        let fs = el(&mut doc, root, Tag::Fieldset, "fs");
        let a = el(&mut doc, fs, Tag::Div, "a");
        let lg = legend_with(&mut doc, fs, "", "box");
        let lg2 = legend_with(&mut doc, fs, "", "box");
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(fs, root), [0.0, 0.0, 300.0, 64.0]);
        assert_rect(rect_in(a, fs), [0.0, 18.0, 300.0, 18.0]);
        assert_rect(rect_in(lg, fs), [0.0, 0.0, 27.0, 18.0]);
        assert_rect(rect_in(lg2, fs), [0.0, 46.0, 300.0, 18.0]);
    }
}

/// A legend with `display: none` or out of flow is not the rendered legend: the next in-flow
/// legend is, and an absolutely positioned one is placed as any absolute box.
#[test]
fn a_hidden_or_absolute_legend_is_not_rendered_as_the_legend() {
    unsafe {
        let css = format!(
            "{RESET} .fs {{ width: 300px; }} .rel {{ position: relative; }} .none {{ display: none; }}
             .abs {{ position: absolute; top: 30px; }}
             .b27 {{ display: block; width: 27px; height: 18px; }} .b29 {{ display: block; width: 29px; height: 18px; }}
             .b30 {{ display: block; width: 30px; height: 18px; }} .a {{ height: 18px; }}"
        );
        let mut doc = doc_with(&css);
        let root = doc.root;
        let fs = el(&mut doc, root, Tag::Fieldset, "fs");
        legend_with(&mut doc, fs, "none", "b27");
        let lg2 = legend_with(&mut doc, fs, "", "b29");
        let a = el(&mut doc, fs, Tag::Div, "a");
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(fs, root), [0.0, 0.0, 300.0, 36.0]);
        assert_rect(rect_in(lg2, fs), [0.0, 0.0, 29.0, 18.0]);
        assert_rect(rect_in(a, fs), [0.0, 18.0, 300.0, 18.0]);

        let mut doc = doc_with(&css);
        let root = doc.root;
        let fs = el(&mut doc, root, Tag::Fieldset, "fs rel");
        let lg = legend_with(&mut doc, fs, "abs", "b30");
        let a = el(&mut doc, fs, Tag::Div, "a");
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(fs, root), [0.0, 0.0, 300.0, 18.0]);
        assert_rect(rect_in(lg, fs), [0.0, 30.0, 30.0, 18.0]);
        assert_rect(rect_in(a, fs), [0.0, 0.0, 300.0, 18.0]);
    }
}

/// The user-agent fieldset (no reset): `margin: 0 2px`, `padding: 0.35em 0.75em 0.625em`, a
/// 2px border.
#[test]
fn user_agent_fieldset_box() {
    unsafe {
        let mut doc = doc_with("html, body { margin: 0; font-size: 16px; } .fs { width: 300px; } .a { height: 18px; }");
        let root = doc.root;
        let fs = el(&mut doc, root, Tag::Fieldset, "fs");
        let a = el(&mut doc, fs, Tag::Div, "a");
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(fs, root), [2.0, 0.0, 328.0, 37.59375]);
        assert_rect(rect_in(a, fs), [14.0, 7.59375, 300.0, 18.0]);
    }
}

/// A legend outside a fieldset is an ordinary block; a fieldset with only a legend is as tall as
/// the legend's margin box, an empty one as its padding.
#[test]
fn legend_alone_and_empty_fieldsets() {
    unsafe {
        let mut doc = doc_with(&format!(
            "{RESET} .w {{ width: 300px; }} .lg {{ margin-bottom: 4px; }} .pt {{ padding-top: 7px; }}
             .box {{ display: block; width: 30px; height: 18px; }}"
        ));
        let root = doc.root;
        let w = el(&mut doc, root, Tag::Div, "w");
        let outside = legend_with(&mut doc, w, "", "box");
        let w2 = el(&mut doc, root, Tag::Div, "w");
        let fs = el(&mut doc, w2, Tag::Fieldset, "");
        let lg = legend_with(&mut doc, fs, "lg", "box");
        let fs2 = el(&mut doc, w2, Tag::Fieldset, "pt");
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(outside, w), [0.0, 0.0, 300.0, 18.0]);
        assert_rect(rect_in(w2, root), [0.0, 18.0, 300.0, 29.0]);
        assert_rect(rect_in(fs, w2), [0.0, 0.0, 300.0, 22.0]);
        assert_rect(rect_in(lg, fs), [0.0, 0.0, 30.0, 18.0]);
        assert_rect(rect_in(fs2, w2), [0.0, 22.0, 300.0, 7.0]);
    }
}

/// A grid fieldset: the grid is the content box's; `margin-left: auto` puts the legend at the
/// end of the padding box's content edge.
#[test]
fn grid_fieldset_and_an_end_aligned_legend() {
    unsafe {
        let mut doc = doc_with(&format!(
            "{RESET} .fs {{ width: 300px; display: grid; grid-template-columns: 1fr 1fr; padding: 4px; }}
             .lg {{ margin-left: auto; }} .box {{ display: block; width: 30px; height: 18px; }} .a {{ height: 18px; }}"
        ));
        let root = doc.root;
        let fs = el(&mut doc, root, Tag::Fieldset, "fs");
        let lg = legend_with(&mut doc, fs, "lg", "box");
        let a = el(&mut doc, fs, Tag::Div, "a");
        let b = el(&mut doc, fs, Tag::Div, "a");
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(fs, root), [0.0, 0.0, 308.0, 44.0]);
        assert_rect(rect_in(lg, fs), [274.0, 0.0, 30.0, 18.0]);
        assert_rect(rect_in(a, fs), [4.0, 22.0, 150.0, 18.0]);
        assert_rect(rect_in(b, fs), [154.0, 22.0, 150.0, 18.0]);
    }
}

/// The legend arrives, hides and leaves after the first commit: each commit lays the fieldset out
/// as Chromium does for the markup it then has (the shadcn case of the first test).
#[test]
fn legend_that_arrives_hides_and_leaves_later() {
    unsafe {
        let mut doc = doc_with(&format!(
            "{RESET} .fs {{ display: flex; flex-direction: column; gap: 16px; width: 300px; }}
             .lg {{ margin-bottom: 6px; }} .gone {{ display: none; }} .box {{ display: block; width: 45px; height: 18px; }}
             .d {{ margin-top: -6px; height: 16px; }} .g {{ height: 40px; }}"
        ));
        let root = doc.root;
        let fs = el(&mut doc, root, Tag::Fieldset, "fs");
        let d = el(&mut doc, fs, Tag::P, "d");
        let g = el(&mut doc, fs, Tag::Div, "g");
        doc.commit(400.0, 600.0);
        // No legend: d at -6 (its margin), g after the gap.
        assert_rect(rect_in(d, fs), [0.0, -6.0, 300.0, 16.0]);
        assert_rect(rect_in(g, fs), [0.0, 26.0, 300.0, 40.0]);

        let lg = doc.create_node(legend());
        doc.set_class_list(lg, "lg");
        el(&mut doc, lg, Tag::Div, "box");
        doc.insert_node(fs, lg, d);
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(fs, root), [0.0, 0.0, 300.0, 90.0]);
        assert_rect(rect_in(lg, fs), [0.0, 0.0, 45.0, 18.0]);
        assert_rect(rect_in(d, fs), [0.0, 18.0, 300.0, 16.0]);
        assert_rect(rect_in(g, fs), [0.0, 50.0, 300.0, 40.0]);

        doc.set_class_list(lg, "lg gone");
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(d, fs), [0.0, -6.0, 300.0, 16.0]);
        assert_rect(rect_in(g, fs), [0.0, 26.0, 300.0, 40.0]);

        doc.set_class_list(lg, "lg");
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(d, fs), [0.0, 18.0, 300.0, 16.0]);

        doc.remove_node(fs, lg);
        doc.commit(400.0, 600.0);
        assert_rect(rect_in(fs, root), [0.0, 0.0, 300.0, 66.0]);
        assert_rect(rect_in(d, fs), [0.0, -6.0, 300.0, 16.0]);
        assert_rect(rect_in(g, fs), [0.0, 26.0, 300.0, 40.0]);
    }
}

/// What the hosts cannot draw fails closed (`-bake-unsupported`, which the signal driver checks
/// after every commit): a fieldset border Chromium draws `groove` (the user-agent `2px groove`),
/// `ridge`, `inset`, `outset` or `double` (the hosts draw solid), and any box a fieldset paints
/// under a rendered legend (Chromium paints it from the legend's middle and cuts the top border
/// behind the legend). A plain box without a rendered legend, and the shadcn FieldSet (preflight:
/// no border, no background), are supported; so is any other element.
#[test]
fn what_a_fieldset_cannot_draw_fails_closed() {
    unsafe {
        let css = format!(
            "html, body {{ margin: 0; }}
             .reset {{ margin: 0; padding: 0; border: 0 solid; }}
             .bg {{ background-color: red; }} .solid {{ border: 1px solid black; }} .top {{ border-top: 2px solid black; }}
             .shadow {{ box-shadow: 0 1px 2px black; }} .outline {{ outline: 2px solid blue; }}
             .groove {{ border: 2px groove gray; }} .none {{ display: none; }}
             .img {{ background-image: linear-gradient(red, blue); }}"
        );
        let mut doc = doc_with(&css);
        let root = doc.root;
        let reason = |doc: &Doc, n: *mut Node| doc.computed_style_prop(n, "-bake-unsupported");
        let case = |doc: &mut Doc, class: &str, legend_class: Option<&str>| {
            let fs = el(doc, root, Tag::Fieldset, class);
            if let Some(lc) = legend_class {
                legend_with(doc, fs, lc, "");
            }
            el(doc, fs, Tag::Div, "");
            fs
        };
        let ua = case(&mut doc, "", None);
        let ua_legend = case(&mut doc, "", Some(""));
        let shadcn = case(&mut doc, "reset", Some("reset"));
        let plain_box = case(&mut doc, "reset bg solid shadow outline", None);
        let hidden_legend = case(&mut doc, "reset bg solid", Some("reset none"));
        let groove_div = el(&mut doc, root, Tag::Div, "groove");
        let painted: Vec<_> = ["reset bg", "reset solid", "reset top", "reset shadow", "reset outline", "reset img"]
            .iter()
            .map(|c| (*c, case(&mut doc, c, Some("reset"))))
            .collect();
        doc.commit(400.0, 600.0);

        let groove = reason(&doc, ua);
        assert!(groove.contains("groove"), "the user-agent fieldset border: {groove:?}");
        assert!(reason(&doc, ua_legend).contains("groove"));
        assert_eq!(reason(&doc, shadcn), "");
        assert_eq!(reason(&doc, plain_box), "");
        assert_eq!(reason(&doc, hidden_legend), "");
        assert_eq!(reason(&doc, groove_div), "");
        for (class, fs) in painted {
            let why = reason(&doc, fs);
            assert!(why.contains("legend"), "{class}: {why:?}");
        }

        // The reason follows the style: the legend hides, the background goes.
        doc.set_class_list(shadcn, "reset bg");
        doc.commit(400.0, 600.0);
        assert!(reason(&doc, shadcn).contains("legend"));
        doc.set_class_list(shadcn, "reset");
        doc.commit(400.0, 600.0);
        assert_eq!(reason(&doc, shadcn), "");
    }
}
