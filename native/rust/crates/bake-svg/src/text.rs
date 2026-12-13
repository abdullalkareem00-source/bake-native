//! SVG `<text>` / `<tspan>` layout: white space collapsed as CSS `white-space: normal` does,
//! `x` / `y` / `dx` / `dy` lists per character, text chunks aligned by `text-anchor`, baselines
//! by `dominant-baseline`. Shaping, metrics and glyph outlines come from the installed
//! `bake_text` backend (feature `text`); without one, text draws nothing.

use crate::renderer::{Doc, Style, TextRun, text_length};
use crate::{SvgElement, Size};

#[cfg_attr(not(feature = "text"), allow(dead_code))]
struct Char {
    c: char,
    /// Index into the styles.
    style: usize,
}

#[derive(Default, Clone, Copy)]
struct Position {
    x: Option<f64>,
    y: Option<f64>,
    dx: f64,
    dy: f64,
}

pub(crate) fn layout(doc: &Doc<'_>, el: &SvgElement, style: &Style, vp: Size) -> Vec<TextRun> {
    let mut styles = vec![style.clone()];
    let mut chars: Vec<Char> = Vec::new();
    // Positioning elements in document order (the text element first): element, style, range.
    let mut ranges: Vec<(&SvgElement, usize, usize, usize)> = Vec::new();
    let mut space = true;
    collect(doc, el, 0, vp, &mut styles, &mut chars, &mut ranges, &mut space);
    while chars.last().is_some_and(|c| c.c == ' ') {
        chars.pop();
    }
    if chars.is_empty() {
        return Vec::new();
    }
    let n = chars.len();
    let mut pos = vec![Position::default(); n];
    for &(e, s, start, end) in &ranges {
        let end = end.min(n);
        if start >= end {
            continue;
        }
        let em = styles[s].font_size;
        let list = |name: &str, reference: f64| -> Vec<f64> {
            e.exact(name)
                .map(|v| {
                    v.split([',', ' ', '\t', '\n'])
                        .filter(|t| !t.is_empty())
                        .filter_map(|t| text_length(t, reference, em))
                        .collect()
                })
                .unwrap_or_default()
        };
        for (i, v) in list("x", vp.width).into_iter().enumerate().take(end - start) {
            pos[start + i].x = Some(v);
        }
        for (i, v) in list("y", vp.height).into_iter().enumerate().take(end - start) {
            pos[start + i].y = Some(v);
        }
        for (i, v) in list("dx", vp.width).into_iter().enumerate().take(end - start) {
            pos[start + i].dx = v;
        }
        for (i, v) in list("dy", vp.height).into_iter().enumerate().take(end - start) {
            pos[start + i].dy = v;
        }
    }
    shape_runs(&styles, &chars, &pos)
}

#[allow(clippy::too_many_arguments)]
fn collect<'a>(
    doc: &Doc<'_>,
    el: &'a SvgElement,
    style: usize,
    vp: Size,
    styles: &mut Vec<Style>,
    chars: &mut Vec<Char>,
    ranges: &mut Vec<(&'a SvgElement, usize, usize, usize)>,
    space: &mut bool,
) {
    let slot = ranges.len();
    ranges.push((el, style, chars.len(), usize::MAX));
    for child in &el.children {
        if child.is_text() {
            for c in child.text_content().chars() {
                let c = match c {
                    '\n' | '\r' => continue,
                    '\t' => ' ',
                    c => c,
                };
                if c == ' ' && *space {
                    continue;
                }
                *space = c == ' ';
                chars.push(Char { c, style });
            }
        } else if matches!(child.local_name().as_str(), "tspan" | "a") {
            let s = doc.style(child, &styles[style], vp);
            if !s.display {
                continue;
            }
            styles.push(s);
            let idx = styles.len() - 1;
            collect(doc, child, idx, vp, styles, chars, ranges, space);
        }
    }
    ranges[slot].3 = chars.len();
}

#[cfg(feature = "text")]
fn shape_runs(styles: &[Style], chars: &[Char], pos: &[Position]) -> Vec<TextRun> {
    use crate::{Path, Point, Rect};
    use bake_text::{OutlineVerb, ShapeRun, TextStyle, TextSystem};
    use std::sync::Arc;

    let Some(backend) = TextSystem::installed() else {
        return Vec::new();
    };
    struct Piece {
        paragraph: bake_text::Paragraph,
        path: Path,
        style: usize,
        x: f64,
        y: f64,
        advance: f64,
        ascent: f64,
        descent: f64,
        chunk: usize,
    }
    let mut pieces: Vec<Piece> = Vec::new();
    let (mut x, mut y) = (0.0, 0.0);
    let mut chunk = 0;
    let mut i = 0;
    while i < chars.len() {
        let p = pos[i];
        if p.x.is_some() || p.y.is_some() {
            if i > 0 {
                chunk += 1;
            }
            x = p.x.unwrap_or(x);
            y = p.y.unwrap_or(y);
        }
        x += p.dx;
        y += p.dy;
        // The run: same style, no positioning after its first character.
        let s = chars[i].style;
        let mut j = i + 1;
        while j < chars.len()
            && chars[j].style == s
            && pos[j].x.is_none()
            && pos[j].y.is_none()
            && pos[j].dx == 0.0
            && pos[j].dy == 0.0
        {
            j += 1;
        }
        let text: String = chars[i..j].iter().map(|c| c.c).collect();
        let st = &styles[s];
        let (family, size, weight, italic) = st.font();
        let ts = TextStyle {
            font_family: Arc::new((*family).clone()),
            font_size: size,
            font_weight: weight,
            italic,
            ..TextStyle::default()
        };
        let units: Vec<u16> = text.encode_utf16().collect();
        let shaped = backend.shape(&units, &[ShapeRun { range: 0..units.len(), style: &ts }]);
        let advance: f64 = shaped.advances.iter().sum();
        let metrics = backend.font_metrics(&ts);
        let shift = st.baseline_shift(metrics.ascent, metrics.descent, backend.x_height(&ts).unwrap_or(0.0));
        let mut path = Path::default();
        if let Some(verbs) = backend.outline(&shaped.paragraph) {
            for v in verbs {
                match v {
                    OutlineVerb::MoveTo(a, b) => path.move_to(Point::new(a, b)),
                    OutlineVerb::LineTo(a, b) => path.line_to(Point::new(a, b)),
                    OutlineVerb::QuadTo(a, b, c, d) => path.quad_to(Point::new(a, b), Point::new(c, d)),
                    OutlineVerb::CubicTo(a, b, c, d, e, f) => {
                        path.cubic_to(Point::new(a, b), Point::new(c, d), Point::new(e, f))
                    }
                    OutlineVerb::Close => path.close(),
                }
            }
        }
        pieces.push(Piece {
            paragraph: shaped.paragraph,
            path,
            style: s,
            x,
            y: y + shift,
            advance,
            ascent: metrics.ascent,
            descent: metrics.descent,
            chunk,
        });
        x += advance;
        i = j;
    }
    // text-anchor per chunk (the style of its first character).
    let chunks = pieces.last().map_or(0, |p| p.chunk + 1);
    for c in 0..chunks {
        let members: Vec<usize> = (0..pieces.len()).filter(|&k| pieces[k].chunk == c).collect();
        let Some(&first) = members.first() else { continue };
        let start = members.iter().map(|&k| pieces[k].x).fold(f64::INFINITY, f64::min);
        let end = members.iter().map(|&k| pieces[k].x + pieces[k].advance).fold(f64::NEG_INFINITY, f64::max);
        let shift = match styles[pieces[first].style].anchor() {
            1 => -(end - start) / 2.0,
            2 => -(end - start),
            _ => 0.0,
        };
        for &k in &members {
            pieces[k].x += shift;
        }
    }
    pieces
        .into_iter()
        .map(|p| TextRun {
            path: p.path.transformed(crate::Transform::translation(p.x, p.y)),
            cell: Rect::new(p.x, p.y - p.ascent, p.advance, p.ascent + p.descent),
            style: styles[p.style].clone(),
            glyphs: Some(crate::renderer::TextGlyphs { backend: backend.clone(), paragraph: p.paragraph, origin: Point::new(p.x, p.y) }),
        })
        .collect()
}

#[cfg(not(feature = "text"))]
fn shape_runs(_: &[Style], _: &[Char], _: &[Position]) -> Vec<TextRun> {
    Vec::new()
}
