//! Named areas and lines from the parity5 layout screen, with a definite middle row.
use bake_core::doc::{Doc, HostCallbacks};
use bake_core::tags::Tag;

#[test]
fn grid_areas_and_lines_place_out_of_order_children_across_updates() {
    unsafe {
        let mut doc = Doc::new(HostCallbacks::default(), std::ptr::null_mut());
        doc.load_stylesheet(
            r#"body { margin: 0 }
               .board { display: grid; width: 320px; gap: 4px;
                 grid-template-areas: "head head head" "side body body" "side foot foot";
                 grid-template-columns: [left] 80px [content] 1fr [mid] 1fr [right];
                 grid-template-rows: 32px 29px 28px [note] 20px; }
               .reverse { grid-template-areas: "head head head" "body body side" "foot foot side"; }
               .foot { grid-area: foot }
               .side { grid-area: side }
               .head { grid-area: head }
               .note { grid-column: mid / right; grid-row: note }"#,
        );
        let grid = doc.create_node(Tag::Div);
        doc.insert_node(doc.root, grid, std::ptr::null_mut());
        let [foot, side, head, note] = ["foot", "side", "head", "note"].map(|class| {
            let item = doc.create_node(Tag::Div);
            doc.set_class_list(item, class);
            doc.insert_node(grid, item, std::ptr::null_mut());
            item
        });
        for class in ["board", "board reverse", "board"] {
            doc.set_class_list(grid, class);
            doc.commit(390.0, 844.0);
            let rect = |node: *mut bake_core::node::Node| {
                let f = (*node).applied.frame.unwrap();
                [f.x, f.y, f.w, f.h]
            };
            assert_eq!(rect(head), [0.0, 0.0, 320.0, 32.0]);
            assert_eq!(rect(note), [204.0, 101.0, 116.0, 20.0]);
            if class == "board" {
                assert_eq!(rect(side), [0.0, 36.0, 80.0, 61.0]);
                assert_eq!(rect(foot), [84.0, 69.0, 236.0, 28.0]);
            } else {
                assert_eq!(rect(side), [204.0, 36.0, 116.0, 61.0]);
                assert_eq!(rect(foot), [0.0, 69.0, 200.0, 28.0]);
            }
        }
    }
}

#[test]
fn named_lines_inside_repeated_tracks_and_after_them_keep_their_indices() {
    unsafe {
        let mut doc = Doc::new(HostCallbacks::default(), std::ptr::null_mut());
        doc.load_stylesheet(
            "body { margin: 0 }
             .board { display: grid; grid-template-columns: 40px repeat(2, [cell] 30px 20px) [tail] 15px }
             .second { grid-column: cell 2 / tail; height: 10px }",
        );
        let grid = doc.create_node(Tag::Div);
        doc.set_class_list(grid, "board");
        doc.insert_node(doc.root, grid, std::ptr::null_mut());
        let item = doc.create_node(Tag::Div);
        doc.set_class_list(item, "second");
        doc.insert_node(grid, item, std::ptr::null_mut());
        doc.commit(390.0, 844.0);
        let f = (*item).applied.frame.unwrap();
        assert_eq!([f.x, f.w], [90.0, 50.0]);
    }
}
