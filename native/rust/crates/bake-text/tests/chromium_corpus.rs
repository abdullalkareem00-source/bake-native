use std::sync::Arc;

use bake_text::{BlockStyle, FixedBackend, LineHeight, TextLayout, TextRun, TextStyle, WhiteSpace};
use serde::Deserialize;

#[derive(Deserialize)]
struct Corpus {
    cases: Vec<Sample>,
}

#[derive(Deserialize)]
struct Sample {
    id: String,
    text: Option<String>,
    runs: Option<Vec<Run>>,
    style: Style,
    expected: Vec<Expectation>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Style {
    font_size: f64,
    line_height: f64,
    letter_spacing: Option<f64>,
    white_space: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Run {
    text: String,
    font_size: Option<f64>,
    letter_spacing: Option<f64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Expectation {
    width: Option<f64>,
    line_starts: Vec<usize>,
    line_count: usize,
}

#[test]
fn fixed_backend_preserves_corpus_structure() {
    let corpus: Corpus = serde_json::from_str(include_str!("../corpus/chromium.json")).unwrap();
    for sample in corpus.cases {
        let style = TextStyle {
            font_size: sample.style.font_size,
            letter_spacing: sample.style.letter_spacing.unwrap_or_default(),
            ..Default::default()
        };
        let white_space = match sample.style.white_space.as_deref().unwrap_or("normal") {
            "normal" => WhiteSpace::Normal,
            "nowrap" => WhiteSpace::Nowrap,
            "pre" => WhiteSpace::Pre,
            "pre-wrap" => WhiteSpace::PreWrap,
            "pre-line" => WhiteSpace::PreLine,
            "break-spaces" => WhiteSpace::BreakSpaces,
            mode => panic!("unknown white-space {mode}"),
        };
        let runs = match sample.runs {
            Some(runs) => runs
                .into_iter()
                .map(|run| {
                    TextRun::new(
                        run.text,
                        TextStyle {
                            font_size: run.font_size.unwrap_or(style.font_size),
                            letter_spacing: run.letter_spacing.unwrap_or(style.letter_spacing),
                            ..style.clone()
                        },
                    )
                })
                .collect(),
            None => vec![TextRun::new(sample.text.unwrap(), style.clone())],
        };
        let layout = TextLayout::new(
            Arc::new(FixedBackend),
            runs,
            BlockStyle {
                text: style,
                white_space,
                line_height: LineHeight::Px(sample.style.line_height),
                ..Default::default()
            },
        );
        let hard_starts = &sample
            .expected
            .iter()
            .find(|check| check.width.is_none())
            .unwrap()
            .line_starts;
        let source = layout.utf16();
        for check in &sample.expected {
            let context = format!("{} width {:?}", sample.id, check.width);
            let lines = layout.lines(check.width);
            let starts: Vec<_> = lines.iter().map(|l| l.start).collect();
            if check.width.is_none() || !white_space.wraps() {
                assert_eq!(starts, check.line_starts, "{context}");
                assert_eq!(lines.len(), check.line_count, "{context}");
            }
            // FixedBackend uses synthetic advances. At finite wrapping widths, check
            // complete UTF-16 coverage and every browser hard break independently of metrics.
            assert!(
                hard_starts.iter().all(|start| starts.contains(start)),
                "{context}"
            );
            let mut end = 0;
            for line in &lines {
                assert_eq!(line.start, end, "{context}");
                assert!(line.start < line.end, "{context}");
                assert!(
                    !(0xDC00..=0xDFFF).contains(&source[line.start]),
                    "{context}"
                );
                end = line.end;
            }
            assert_eq!(end, source.len(), "{context}");
            assert_eq!(
                layout.measure(check.width).1,
                lines.len() as f64 * sample.style.line_height,
                "{context}"
            );
        }
    }
}
