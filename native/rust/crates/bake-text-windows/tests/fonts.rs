//! Font matching and system fallback.
#![cfg(windows)]

use std::path::PathBuf;
use std::sync::Arc;

use bake_text::{ShapeRun, TextBackend, TextStyle};
use bake_text_windows::DirectWriteBackend;

fn style(families: &[&str]) -> TextStyle {
    TextStyle { font_family: Arc::new(families.iter().map(|s| s.to_string()).collect()), ..Default::default() }
}

#[test]
fn generic_families_map_to_chromium_windows_defaults() {
    let b = DirectWriteBackend::new().unwrap();
    assert_eq!(b.resolved_family(&style(&["sans-serif"])), "Arial");
    assert_eq!(b.resolved_family(&style(&["system-ui"])), "Segoe UI");
    assert_eq!(b.resolved_family(&style(&["\"No Such Family\"", "monospace"])), "Consolas");
    assert_eq!(b.resolved_family(&style(&["No Such Family"])), "Times New Roman");
}

#[test]
fn characters_missing_from_the_face_use_system_fallback() {
    let font = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../bake-text/corpus/fonts/BakeCorpusSans-Regular.ttf");
    let b = DirectWriteBackend::with_font_files(&[font]).unwrap();
    let s = style(&["Bake Corpus Sans"]);
    // Thai is not in the corpus face.
    let text: Vec<u16> = "ok สวัสดี".encode_utf16().collect();
    let shaped = b.shape(&text, &[ShapeRun { range: 0..text.len(), style: &s }]);
    assert!(b.fallback_runs() > 0);
    assert!(shaped.advances[3..].iter().sum::<f64>() > 20.0, "{:?}", shaped.advances);
    assert!(shaped.advances[..2].iter().all(|&a| a > 0.0));
}
