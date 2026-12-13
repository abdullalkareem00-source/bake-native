//! Exercise the actual host payload, including the color inherited by a group.
use bake_core::doc::{Doc, HostCallbacks};
use bake_core::tags::Tag;
use bake_svg::{Size, SvgElement, SvgRgba, Transform, rasterize};
use std::ffi::c_void;

unsafe extern "C" fn create(ctx: *mut c_void, _: u32) -> *mut c_void {
    ctx
}

unsafe extern "C" fn payload(ctx: *mut c_void, _: *mut c_void, _: u32, ptr: *const u8, len: usize) {
    unsafe { *ctx.cast::<Vec<u8>>() = std::slice::from_raw_parts(ptr, len).to_vec() };
}

#[test]
fn svg_descendant_current_color_tracks_css_and_theme_without_overriding_inline_style() {
    let mut xml = Vec::<u8>::new();
    let mut doc = Doc::new(
        HostCallbacks {
            ctx: (&raw mut xml).cast(),
            create_view: Some(create),
            set_custom_payload: Some(payload),
            ..HostCallbacks::default()
        },
        std::ptr::null_mut(),
    );
    unsafe {
        doc.load_stylesheet(
            ".art .streets { color: #c62828 }
             .lane { color: #2e7d32 }
             @media (prefers-color-scheme: dark) { .streets.road { color: #ef9a9a } }",
        );
        let svg = doc.create_node(Tag::Svg);
        doc.set_class_list(svg, "art");
        doc.set_custom_payload(svg, r##"<svg class="art" width="3" height="1">
          <g class="streets road" fill="currentColor">
            <rect width="1" height="1"/>
            <rect x="1" width="1" height="1" class="lane" color="#000000"/>
            <rect x="2" width="1" height="1" class="lane" style="color:#1565c0"/>
          </g></svg>"##);
        doc.insert_node(doc.root, svg, std::ptr::null_mut());
        for dark in [false, true, false] {
            doc.set_environment(dark, 1.0, false, "en");
            doc.commit(390.0, 844.0);
            let image = SvgElement::parse(std::str::from_utf8(&xml).unwrap()).unwrap();
            let pixels = rasterize(&image, Size::new(3.0, 1.0), 3, 1, Transform::IDENTITY, SvgRgba::from_hex(0)).unwrap();
            let street = if dark { [239, 154, 154, 255] } else { [198, 40, 40, 255] };
            assert_eq!(pixels.data, [street, [46, 125, 50, 255], [21, 101, 192, 255]].concat());
        }
    }
}

#[test]
fn svg_host_snaps_the_origin_but_preserves_the_viewport_even_within_one_device_pixel() {
    unsafe extern "C" fn frame(ctx: *mut c_void, _: *mut c_void, x: f32, y: f32, w: f32, h: f32) {
        unsafe { *ctx.cast::<[f32; 4]>() = [x, y, w, h] };
    }
    let mut painted = [0.0f32; 4];
    let mut doc = Doc::new(
        HostCallbacks {
            ctx: (&raw mut painted).cast(),
            create_view: Some(create),
            set_frame: Some(frame),
            ..HostCallbacks::default()
        },
        std::ptr::null_mut(),
    );
    unsafe {
        doc.set_environment(false, 2.0, false, "en");
        doc.load_stylesheet(
            "svg { position:absolute; left:1.125px; top:2.375px; width:80px; height:102.875px }
             svg.short { height:102.8125px }",
        );
        let svg = doc.create_node(Tag::Svg);
        doc.set_custom_payload(svg, r#"<svg viewBox="0 0 84 108"><circle cx="42" cy="54" r="40"/></svg>"#);
        doc.insert_node(doc.root, svg, std::ptr::null_mut());
        doc.commit(390.0, 844.0);
        assert_eq!(painted, [1.0, 2.5, 80.0, 102.875]);
        doc.set_class_list(svg, "short");
        doc.commit(390.0, 844.0);
        assert_eq!(painted, [1.0, 2.5, 80.0, 102.8125]);
    }
}
