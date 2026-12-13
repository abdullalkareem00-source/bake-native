//! The native view tree must place a viewport button above later page content while its
//! layout and event ancestry still belong to the inner scroller.
#![allow(unsafe_op_in_unsafe_fn)]

use bake_core::doc::{Doc, HostCallbacks};
use bake_core::tags::Tag;
use std::collections::HashMap;
use std::ffi::c_void;
use std::ptr::null_mut;

type View = *mut c_void;

#[derive(Default)]
struct Views {
    next: usize,
    parents: HashMap<View, View>,
    origins: HashMap<View, (f32, f32)>,
    removed: Vec<(View, View)>,
}

unsafe extern "C" fn create(ctx: View, _: u32) -> View {
    let views = &mut *ctx.cast::<Views>();
    views.next += 1;
    views.next as View
}

unsafe extern "C" fn insert(ctx: View, parent: View, child: View, _: i32) {
    (*ctx.cast::<Views>()).parents.insert(child, parent);
}

unsafe extern "C" fn remove(ctx: View, parent: View, child: View) {
    let views = &mut *ctx.cast::<Views>();
    views.removed.push((parent, child));
    if views.parents.get(&child) == Some(&parent) {
        views.parents.remove(&child);
    }
}

unsafe extern "C" fn set_frame(ctx: View, view: View, x: f32, y: f32, _: f32, _: f32) {
    (*ctx.cast::<Views>()).origins.insert(view, (x, y));
}

#[test]
fn fixed_view_escapes_overflow_but_respects_a_transform_and_its_wrappers_lifetime() {
    let mut views = Views::default();
    let cb = HostCallbacks {
        ctx: std::ptr::from_mut(&mut views).cast(),
        create_view: Some(create),
        insert_child: Some(insert),
        remove_child: Some(remove),
        set_frame: Some(set_frame),
        ..Default::default()
    };
    let root = 99 as View;
    let mut doc = Doc::new(cb, root);
    unsafe {
        doc.load_stylesheet(
            "body { margin: 0 }
         .list { height: 150px; margin: 20px; overflow: auto }
         .local { transform: translateX(0px) }
         .hidden { display: none }
         .fab { position: fixed; right: 16px; bottom: 16px; width: 48px; height: 48px }",
        );
        let list = doc.create_node(Tag::Div);
        let button = doc.create_node(Tag::Div);
        doc.set_class_list(list, "list");
        doc.set_class_list(button, "fab");
        doc.insert_node(list, button, null_mut());
        doc.insert_node(doc.root, list, null_mut());
        doc.commit(390.0, 844.0);
        let v = (*button).view;
        assert_eq!(views.parents[&v], root);
        assert_eq!(views.origins[&v], (326.0, 780.0));
        assert_eq!((*button).parent, list);

        doc.set_class_list(list, "list local");
        doc.commit(390.0, 844.0);
        assert_eq!(views.parents[&v], (*list).view);
        assert_eq!(views.origins[&v], (286.0, 86.0));
        doc.set_class_list(list, "list");
        doc.commit(390.0, 844.0);
        assert_eq!(views.parents[&v], root);
        doc.set_class_list(list, "list hidden");
        doc.commit(390.0, 844.0);
        assert!(!views.parents.contains_key(&v));

        doc.set_class_list(list, "list");
        doc.commit(390.0, 844.0);
        assert_eq!(views.parents[&v], root);
        doc.remove_node(doc.root, list);
        assert!(!views.parents.contains_key(&v));
        assert_eq!(views.removed.last(), Some(&(root, v)));
    }
}

#[test]
fn opening_a_popover_escapes_its_clipped_stacking_context_for_paint_and_input() {
    let mut views = Views::default();
    let cb = HostCallbacks {
        ctx: std::ptr::from_mut(&mut views).cast(),
        create_view: Some(create),
        insert_child: Some(insert),
        remove_child: Some(remove),
        set_frame: Some(set_frame),
        ..Default::default()
    };
    let root = 99 as View;
    let mut doc = Doc::new(cb, root);
    unsafe {
        doc.load_stylesheet(
            "body { margin: 0 }
             .clip { width: 80px; height: 40px; overflow: hidden; position: relative;
                     z-index: 1; transform: translateX(25px) }
             .menu { inset: auto; top: 60px; left: 10px; width: 100px; height: 50px;
                     margin: 0; padding: 0; border: 0 }",
        );
        let clip = doc.create_node(Tag::Div);
        let menu = doc.create_node(Tag::Div);
        doc.set_class_list(clip, "clip");
        doc.set_class_list(menu, "menu");
        doc.set_attr(menu, "popover", Some("manual"));
        doc.insert_node(clip, menu, null_mut());
        doc.insert_node(doc.root, clip, null_mut());
        doc.commit(390.0, 844.0);
        for _ in 0..2 {
            doc.show_popover(menu, false);
            doc.commit(390.0, 844.0);
            let v = (*menu).view;
            assert_eq!(views.parents[&v], root);
            assert_eq!(views.origins[&v], (10.0, 60.0));
            assert_eq!((*menu).parent, clip);
            assert_eq!(bake_core::events::hit_test(doc.root, &doc.overlays, 13.0, 62.0), menu);
            assert_eq!(bake_core::events::bounding_client_rect(menu).x, 10.0);
            assert!(doc.layout_dump_json().contains("\"rect\":[10,60,100,50]"));
            doc.hide_overlay(menu);
            doc.commit(390.0, 844.0);
            assert!(!views.parents.contains_key(&v));
            assert_ne!(bake_core::events::hit_test(doc.root, &doc.overlays, 13.0, 62.0), menu);
        }
    }
}
