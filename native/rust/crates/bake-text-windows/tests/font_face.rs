//! `@font-face` on DirectWrite against Chromium (bake-text/corpus/font-face.json, from
//! font-face.ts): the faces of corpus/fonts/face/faces.css (two static weights of one family, a
//! variable WOFF2 face, unicode-range segments, a face without U+0020) matched by the shared CSS
//! Fonts 4 rules (`bake_text::faces`) and loaded app-scoped. Line starts exact; the first baseline
//! and the `line-height: normal` block height within 1/64 px (Chromium's LayoutUnit); each line's
//! width within 2/64 px (Chromium's is the difference of two snapped range-rect edges).
//!
//! `cargo test -p bake-text-windows --test font_face -- --nocapture` prints the per-case table.
#![cfg(windows)]

use std::path::PathBuf;
use std::sync::Arc;

use bake_text::faces::FontFaceSet;
use bake_text::{BlockStyle, LineHeight, TextLayout, TextRun, TextStyle};
use bake_text_windows::DirectWriteBackend;
use serde::Deserialize;

#[derive(Deserialize)]
struct Corpus {
    chromium: String,
    css: String,
    cases: Vec<Case>,
}

#[derive(Deserialize)]
struct Case {
    id: String,
    family: String,
    weight: i64,
    size: f64,
    text: String,
    expected: Vec<Expected>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Expected {
    width: Option<f64>,
    line_starts: Vec<usize>,
    line_widths: Vec<f64>,
    baseline: f64,
    height: f64,
}

/// One LayoutUnit.
const TOLERANCE: f64 = 1.0 / 64.0 + 1e-9;
/// A line width is the difference of two LayoutUnit-snapped edges in Chromium (range rects).
const WIDTH_TOLERANCE: f64 = 2.0 / 64.0 + 1e-9;

fn corpus_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../bake-text/corpus")
}

fn faces(corpus: &Corpus) -> FontFaceSet {
    let path = corpus_dir().join(&corpus.css);
    let sheet = bake_css::StyleSheet::new(&std::fs::read_to_string(&path).unwrap());
    assert_eq!(sheet.font_faces.len(), 6, "every rule of faces.css parses");
    FontFaceSet::from_rules(&sheet.font_faces, path.parent().unwrap())
}

fn families(list: &str) -> Vec<String> {
    list.split(',').map(|f| f.trim().to_string()).collect()
}

#[test]
fn matches_chromium() {
    let corpus: Corpus = serde_json::from_str(&std::fs::read_to_string(corpus_dir().join("font-face.json")).unwrap()).unwrap();
    let backend = Arc::new(DirectWriteBackend::with_faces(faces(&corpus)).unwrap());
    let mut failures = Vec::new();
    let mut max = 0.0f64;
    println!("Chromium {}\n| case | starts | widths / baseline / height (max delta px) |\n| --- | --- | --- |", corpus.chromium);
    for c in &corpus.cases {
        let style = TextStyle {
            font_family: Arc::new(families(&c.family)),
            font_size: c.size,
            font_weight: c.weight,
            font_synthesis_weight: false,
            font_synthesis_style: false,
            ..Default::default()
        };
        let t = TextLayout::new(backend.clone(), vec![TextRun::new(c.text.clone(), style.clone())], BlockStyle { text: style, line_height: LineHeight::Normal, ..Default::default() });
        let (mut starts_ok, mut case_max) = (0, 0.0f64);
        for e in &c.expected {
            let context = format!("{} width={}", c.id, e.width.map_or("max-content".into(), |w| w.to_string()));
            let lines = t.lines(e.width);
            let starts: Vec<usize> = lines.iter().map(|l| l.start).collect();
            if starts == e.line_starts {
                starts_ok += 1;
            } else {
                failures.push(format!("BREAK {context}: Chromium {:?} DirectWrite {starts:?}", e.line_starts));
            }
            let mut check = |what: &str, chromium: f64, ours: f64| {
                let d = (chromium - ours).abs();
                case_max = case_max.max(d);
                if d > if what.ends_with("width") { WIDTH_TOLERANCE } else { TOLERANCE } {
                    failures.push(format!("METRIC {context} {what}: Chromium {chromium} DirectWrite {ours} (delta {d:.6})"));
                }
            };
            for (k, l) in lines.iter().enumerate().take(e.line_widths.len()) {
                check(&format!("line {k} width"), e.line_widths[k], l.width);
            }
            let (w, h) = t.measure(e.width);
            check("height", e.height, h);
            let boxes = t.line_boxes(e.width.unwrap_or(w));
            check("baseline", e.baseline, boxes[0].baseline);
        }
        max = max.max(case_max);
        println!("| {} | {starts_ok}/{} | {case_max:.6} |", c.id, c.expected.len());
    }
    for f in &failures {
        println!("{f}");
    }
    println!("max delta {max} px");
    assert_eq!(backend.fallback_runs(), 0, "every corpus glyph comes from an app face");
    assert!(failures.is_empty(), "{} differences from Chromium (see --nocapture)", failures.len());
}

/// The faces CSS Fonts 4 picks, by what DirectWrite loaded for them.
#[test]
fn matching_picks_the_css_face() {
    let corpus: Corpus = serde_json::from_str(&std::fs::read_to_string(corpus_dir().join("font-face.json")).unwrap()).unwrap();
    let backend = DirectWriteBackend::with_faces(faces(&corpus)).unwrap();
    let width = |family: &str, weight: i64| {
        let style = TextStyle { font_family: Arc::new(families(family)), font_weight: weight, font_size: 16.0, ..Default::default() };
        bake_text::single_line_width(&backend, "Sphinx of black quartz", &style)
    };
    let (regular, bold) = (width("\"Bake Face\"", 400), width("\"Bake Face\"", 700));
    assert!(bold > regular + 1.0, "bold {bold} regular {regular}");
    // 400..=500: the regular face (no face up to 500, then below); 600 and up: bold; below 400:
    // the regular face (none below, then above).
    for (w, expected) in [(100, regular), (300, regular), (500, regular), (600, bold), (900, bold)] {
        assert_eq!(width("\"Bake Face\"", w), expected, "weight {w}");
    }
    // The variable face follows the weight continuously.
    let v: Vec<f64> = [100, 300, 400, 550, 700, 900].iter().map(|&w| width("\"Bake Face Var\"", w)).collect();
    assert!(v.windows(2).all(|p| p[1] > p[0]), "{v:?}");
    // A family the app does not declare falls through to the next one.
    assert_eq!(width("Not Declared, \"Bake Face\"", 400), regular);
    // The Digits face has no U+0020: "Bake Face" is the first available font (metrics).
    let digits = TextStyle { font_family: Arc::new(families("\"Bake Face Digits\", \"Bake Face\"")), ..Default::default() };
    assert_eq!(backend.resolved_family(&digits), "Bake Face");
}
