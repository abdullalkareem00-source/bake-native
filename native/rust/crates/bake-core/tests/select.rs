//! `<select>` boxes the author styles (`appearance: none`, as shadcn's NativeSelect), against
//! Chromium 159 with Bake Parity Sans: such a select is as wide as its widest option label
//! (rounded up) plus its padding and border, and shows its selected option's label.

#![allow(unsafe_op_in_unsafe_fn)]

use std::ffi::c_void;

use bake_core::controls::SelectOptions;
use bake_core::doc::{Doc, HostCallbacks};
use bake_core::node::Node;
use bake_core::tags::Tag;

/// Bake Parity Sans advances in Chromium (canvas `measureText`, 14px and 16px).
const ADVANCES: &[(&str, f32, f32)] = &[
    ("Select a fruit", 14.0, 81.826171875),
    ("Banana split long", 14.0, 113.4287109375),
    ("Apple", 14.0, 37.611328125),
    ("A", 16.0, 9.3),
];

unsafe extern "C" fn measure(
    _ctx: *mut c_void,
    utf8: *const u8,
    len: usize,
    font_size: f32,
    _weight: u16,
    _max_lines: u8,
    _max_w: f32,
    out_w: *mut f32,
    out_h: *mut f32,
) {
    let text = std::str::from_utf8(std::slice::from_raw_parts(utf8, len)).unwrap();
    *out_w = ADVANCES
        .iter()
        .find(|(t, fs, _)| *t == text && *fs == font_size)
        .map_or(text.chars().count() as f32 * font_size * 0.6, |a| a.2);
    *out_h = (font_size * 1.45).round();
}

static NEXT_VIEW: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(16);

unsafe extern "C" fn create_view(_ctx: *mut c_void, _kind: u32) -> *mut c_void {
    NEXT_VIEW.fetch_add(16, std::sync::atomic::Ordering::Relaxed) as *mut c_void
}

/// `<div class="w"><select class="{class}">…</select></div>` with the options the JS driver
/// hands the select as its payload.
unsafe fn select_in_wrapper(
    css: &str,
    class: &str,
    labels: &[&str],
) -> (Box<Doc>, *mut Node, *mut Node) {
    select_in_wrapper_at(1.0, css, class, labels)
}

/// [`select_in_wrapper`] on a display of `dpr` device pixels per CSS px.
unsafe fn select_in_wrapper_at(
    dpr: f32,
    css: &str,
    class: &str,
    labels: &[&str],
) -> (Box<Doc>, *mut Node, *mut Node) {
    let mut doc = Doc::new(
        HostCallbacks {
            measure_text: Some(measure),
            create_view: Some(create_view),
            ..HostCallbacks::default()
        },
        std::ptr::null_mut(),
    );
    doc.set_environment(false, dpr, false, "en");
    doc.load_stylesheet(css);
    let wrap = doc.create_node(Tag::Div);
    doc.set_class_list(wrap, "w");
    let sel = doc.create_node(Tag::Select);
    doc.set_class_list(sel, class);
    let options: Vec<String> = labels
        .iter()
        .map(|l| format!(r#"{{"value":"{l}","label":"{l}"}}"#))
        .collect();
    doc.set_custom_payload(
        sel,
        &format!(
            r#"{{"options":[{}],"value":"{}"}}"#,
            options.join(","),
            labels[0]
        ),
    );
    doc.insert_node(wrap, sel, std::ptr::null_mut());
    let root = doc.root;
    doc.insert_node(root, wrap, std::ptr::null_mut());
    doc.commit(390.0, 844.0);
    (doc, wrap, sel)
}

const CSS: &str = r#"
    body { margin: 0; font-size: 16px; }
    .w { position: relative; width: fit-content; }
    .s { appearance: none; box-sizing: border-box; height: 32px; width: 100%; min-width: 0;
         border: 1px solid #ccc; border-radius: 8px; background: transparent;
         padding: 4px 32px 4px 10px; font-size: 14px; line-height: 20px; }
    .s2 { appearance: none; box-sizing: border-box; border: 1px solid #ccc; padding: 4px 32px 4px 10px; font-size: 14px; }
    .s3 { appearance: none; box-sizing: border-box; border: 1px solid #ccc; padding: 4px 32px 4px 10px; font-size: 16px; }
    .native { font-size: 14px; }
"#;

fn size(n: *mut Node) -> (f32, f32) {
    let f = unsafe { (*n).applied.frame.unwrap() };
    (f.w, f.h)
}

/// shadcn's NativeSelect: a `w-fit` wrapper around a `w-full h-8` select. Chromium: wrapper and
/// select are 158 wide (ceil(113.43) + 42 padding + 2 border).
#[test]
fn an_author_select_is_as_wide_as_its_widest_label() {
    unsafe {
        let (_doc, wrap, sel) =
            select_in_wrapper(CSS, "s", &["Select a fruit", "Apple", "Banana split long"]);
        assert_eq!(size(wrap), (158.0, 32.0));
        assert_eq!(size(sel), (158.0, 32.0));
        // Chromium: 126 (ceil(81.83) + 44) and 54 (ceil(9.3) + 44).
        let (_doc, _, sel) = select_in_wrapper(CSS, "s2", &["Select a fruit", "Apple"]);
        assert_eq!(size(sel).0, 126.0);
        let (_doc, _, sel) = select_in_wrapper(CSS, "s3", &["A"]);
        assert_eq!(size(sel).0, 54.0);
    }
}

/// Chromium lays out in device pixels (zoom for device scale), so the widest label is rounded up to
/// a device pixel, not a CSS px. Measured in parity5 (react-shadcn NativeSelect, iPhone 17 at 3x):
/// the select is 116.67 wide, not 117. At 3x: ceil(3 × 113.43) / 3 = 113.67 and ceil(3 × 37.61) / 3
/// = 37.67; at 2x: 113.5 and 38.
#[test]
fn an_author_selects_label_width_is_rounded_up_to_a_device_pixel() {
    unsafe {
        // Within a layout unit (1/64 px, as Chromium's LayoutUnit).
        let (_doc, _, sel) = select_in_wrapper_at(3.0, CSS, "s", &["Apple", "Banana split long"]);
        assert!((size(sel).0 - (341.0 / 3.0 + 44.0)).abs() <= 1.0 / 64.0, "{:?}", size(sel));
        let (_doc, _, sel) = select_in_wrapper_at(3.0, CSS, "s2", &["Apple"]);
        assert!((size(sel).0 - (113.0 / 3.0 + 44.0)).abs() <= 1.0 / 64.0, "{:?}", size(sel));
        let (_doc, _, sel) = select_in_wrapper_at(2.0, CSS, "s", &["Apple", "Banana split long"]);
        assert_eq!(size(sel).0, 113.5 + 44.0);
        let (_doc, _, sel) = select_in_wrapper_at(2.0, CSS, "s2", &["Apple"]);
        assert_eq!(size(sel).0, 38.0 + 44.0);
    }
}

/// A select the platform draws keeps the host's control size: its options do not size it.
#[test]
fn a_native_select_keeps_the_control_size() {
    unsafe {
        let (_doc, _, sel) =
            select_in_wrapper(CSS, "native", &["Select a fruit", "Banana split long"]);
        // The 140×34 control inside the user-agent 1px border.
        assert_eq!(size(sel), (142.0, 36.0));
    }
}

#[test]
fn a_select_shows_its_selected_options_label() {
    let opts = SelectOptions::parse(
        r#"{"options":[{"value":"a","label":"Apple \"red\""},{"value":"b","label":"Banana \u00e9\ud83c\udf4c"},{"value":"","label":"None"}],"value":"b"}"#,
    )
    .unwrap();
    assert_eq!(opts.options.len(), 3);
    // The payload's value, unless the control has its own.
    assert_eq!(opts.selected_label(""), "Banana \u{e9}\u{1f34c}");
    assert_eq!(opts.selected_label("a"), "Apple \"red\"");
    // No option has the value: the first option is selected.
    assert_eq!(opts.selected_label("zzz"), "Apple \"red\"");
    // Extra keys (a SwiftUI picker's appearance) are not options.
    let picker = SelectOptions::parse(
        r#"{"options":[{"value":1,"label":"One"}],"value":"1","appearance":"menu"}"#,
    )
    .unwrap();
    assert_eq!(picker.selected_label(""), "One");
    assert_eq!(
        SelectOptions::parse(r#"{"options":[]}"#)
            .unwrap()
            .selected_label(""),
        ""
    );
    // Not a select payload.
    for bad in [
        "",
        "<svg/>",
        r#"{"value":"a"}"#,
        r#"{"options":[{"label":"x"}]"#,
        r#"{"options":[]} x"#,
    ] {
        assert_eq!(SelectOptions::parse(bad), None, "{bad}");
    }
}

thread_local! {
    static PAYLOAD_TYPES: std::cell::RefCell<Vec<u32>> = const { std::cell::RefCell::new(Vec::new()) };
}

unsafe extern "C" fn record_payload(
    _ctx: *mut c_void,
    _view: *mut c_void,
    type_id: u32,
    _utf8: *const u8,
    _len: usize,
) {
    PAYLOAD_TYPES.with(|t| t.borrow_mut().push(type_id));
}

/// The host learns which selects are the author's from the type their payload comes with, and
/// gets the payload again when the select's appearance changes.
#[test]
fn the_host_draws_an_author_select_as_text() {
    use bake_core::custom_view::{CUSTOM_TYPE_AUTHOR_CONTROL, CUSTOM_TYPE_CONTROL};
    unsafe {
        let mut doc = Doc::new(
            HostCallbacks {
                measure_text: Some(measure),
                create_view: Some(create_view),
                set_custom_payload: Some(record_payload),
                ..HostCallbacks::default()
            },
            std::ptr::null_mut(),
        );
        doc.load_stylesheet(CSS);
        let sel = doc.create_node(Tag::Select);
        doc.set_class_list(sel, "s2");
        doc.set_custom_payload(
            sel,
            r#"{"options":[{"value":"a","label":"Apple"}],"value":"a"}"#,
        );
        let root = doc.root;
        doc.insert_node(root, sel, std::ptr::null_mut());
        doc.commit(390.0, 844.0);
        doc.set_class_list(sel, "native");
        doc.commit(390.0, 844.0);
        doc.set_class_list(sel, "native other");
        doc.commit(390.0, 844.0);
        assert_eq!(
            PAYLOAD_TYPES.with(|t| t.take()),
            [CUSTOM_TYPE_AUTHOR_CONTROL, CUSTOM_TYPE_CONTROL]
        );
    }
}

thread_local! {
    static TEXTS: std::cell::RefCell<Vec<(String, [f32; 4])>> = const { std::cell::RefCell::new(Vec::new()) };
}

unsafe extern "C" fn record_text(
    _ctx: *mut c_void,
    _view: *mut c_void,
    utf8: *const u8,
    len: usize,
    meta: *const bake_core::style::AppliedTextMeta,
) {
    let s = std::str::from_utf8(std::slice::from_raw_parts(utf8, len)).unwrap().to_owned();
    let m = &*meta;
    TEXTS.with(|t| t.borrow_mut().push((s, [m.inset_top, m.inset_right, m.inset_bottom, m.inset_left])));
}

/// An author select hands the host its selected option's label as text, where Chromium draws it:
/// one line (its line height) centered in the content box. Chromium 159, Bake Parity Sans 14px:
/// in shadcn's `h-8 py-1 pr-8 pl-2.5 border` select the ink of "HHHH" starts 12px down, 6px below
/// the line's top as in a 20px div line, so the line's top is 6 (5 + (22 − 20) / 2); in a 60px
/// select without padding or border it is 20.
#[test]
fn an_author_select_draws_its_label_centered_in_its_content_box() {
    unsafe {
        let mut doc = Doc::new(
            HostCallbacks {
                measure_text: Some(measure),
                create_view: Some(create_view),
                set_text: Some(record_text),
                ..HostCallbacks::default()
            },
            std::ptr::null_mut(),
        );
        doc.load_stylesheet(&format!("{CSS} .tall {{ appearance: none; border: 0; padding: 0; height: 60px; font-size: 14px; line-height: 20px; }}"));
        let root = doc.root;
        let sel = doc.create_node(Tag::Select);
        doc.set_class_list(sel, "s");
        doc.set_custom_payload(sel, r#"{"options":[{"value":"a","label":"Apple"},{"value":"b","label":"Banana"}],"value":"a"}"#);
        doc.insert_node(root, sel, std::ptr::null_mut());
        let tall = doc.create_node(Tag::Select);
        doc.set_class_list(tall, "tall");
        doc.set_custom_payload(tall, r#"{"options":[{"value":"a","label":"Apple"}],"value":"a"}"#);
        doc.insert_node(root, tall, std::ptr::null_mut());
        doc.commit(390.0, 844.0);
        assert_eq!(
            TEXTS.with(|t| t.take()),
            [("Apple".to_owned(), [6.0, 33.0, 6.0, 11.0]), ("Apple".to_owned(), [20.0, 0.0, 20.0, 0.0])]
        );
        // Picking another option shows its label.
        doc.set_attr(sel, "value", Some("b"));
        doc.commit(390.0, 844.0);
        assert_eq!(TEXTS.with(|t| t.take()), [("Banana".to_owned(), [6.0, 33.0, 6.0, 11.0])]);
        // A select the platform draws gets no text.
        doc.set_class_list(sel, "native");
        doc.commit(390.0, 844.0);
        assert_eq!(TEXTS.with(|t| t.take()), []);
    }
}

thread_local! {
    static CALLS: std::cell::RefCell<Vec<String>> = const { std::cell::RefCell::new(Vec::new()) };
}

unsafe extern "C" fn log_payload(_ctx: *mut c_void, _view: *mut c_void, type_id: u32, _utf8: *const u8, _len: usize) {
    CALLS.with(|c| c.borrow_mut().push(format!("payload {type_id}")));
}

unsafe extern "C" fn log_text(
    _ctx: *mut c_void,
    _view: *mut c_void,
    utf8: *const u8,
    len: usize,
    _meta: *const bake_core::style::AppliedTextMeta,
) {
    let s = std::str::from_utf8(std::slice::from_raw_parts(utf8, len)).unwrap();
    CALLS.with(|c| c.borrow_mut().push(format!("text {s}")));
}

/// The host learns a select is the author's from its payload's type before it gets the label to
/// draw: on the first commit and when the select becomes the author's, the payload comes first.
#[test]
fn the_host_knows_a_select_is_the_authors_before_its_label_comes() {
    unsafe {
        let mut doc = Doc::new(
            HostCallbacks {
                measure_text: Some(measure),
                create_view: Some(create_view),
                set_custom_payload: Some(log_payload),
                set_text: Some(log_text),
                ..HostCallbacks::default()
            },
            std::ptr::null_mut(),
        );
        doc.load_stylesheet(CSS);
        let sel = doc.create_node(Tag::Select);
        doc.set_class_list(sel, "s");
        doc.set_custom_payload(sel, r#"{"options":[{"value":"a","label":"Apple"}],"value":"a"}"#);
        let root = doc.root;
        doc.insert_node(root, sel, std::ptr::null_mut());
        doc.commit(390.0, 844.0);
        assert_eq!(CALLS.with(|c| c.take()), ["payload 7", "text Apple"]);
        doc.set_class_list(sel, "native");
        doc.commit(390.0, 844.0);
        assert_eq!(CALLS.with(|c| c.take()), ["payload 4"]);
        doc.set_class_list(sel, "s");
        doc.commit(390.0, 844.0);
        assert_eq!(CALLS.with(|c| c.take()), ["payload 7", "text Apple"]);
    }
}

#[test]
fn a_scene_picker_sizes_the_label_and_arrow_until_the_host_reports_its_size() {
    unsafe {
        let (mut doc, _, sel) = select_in_wrapper(CSS, "native", &["Apple", "Banana split long"]);
        doc.layout.html_pickers = true;
        doc.set_class_list(sel, "s");
        doc.commit(390.0, 844.0);
        assert_eq!(size(sel), (158.0, 32.0));
        doc.set_class_list(sel, "native");
        doc.commit(390.0, 844.0);
        // Chromium 159, 14px Bake Parity Sans, ceil(113.43) + 20px for label inset and arrow + border.
        assert_eq!(size(sel), (136.0, 24.0));
        doc.set_intrinsic_size(sel, 180.0, 38.0);
        doc.commit(390.0, 844.0);
        assert_eq!(size(sel), (182.0, 40.0));
    }
}
