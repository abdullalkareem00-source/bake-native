//! Per-layout line-break cache: measuring (max-content, min-content, the double measure of a
//! definite width) and drawing take their lines from here, so each width class is broken once
//! and draw paints the lines that were measured.
//!
//! Width classes:
//! - **Unconstrained** (`None`, max-content): the hard lines. A block that does not wrap
//!   (`nowrap`, `pre`) breaks only there at any width (a definite width only changes which
//!   trailing spaces count, derived like the next class).
//! - **Fits**: a wrapping block at a width `w` that every unconstrained line fits in (by the
//!   fit measure the greedy pass compares candidates with, [`TextLayout::fit_measure`]) keeps the unconstrained breaks: the greedy pass
//!   would accept every hard line whole. Only the final widths are re-derived for `w` (fit widths;
//!   `pre-wrap` preserved trailing spaces hang by what overflows `w`), arithmetically, without
//!   measuring. This covers a box stretched past its text and a leaf shrunk to `ceil(max-content)`.
//! - **Definite** widths (min-content included, which is a width below every piece): each greedy
//!   pass records the width range over which its result cannot change — from the widest candidate
//!   it accepted (measure `<= w`) to the narrowest one it rejected (measure `> w`), narrowed where a
//!   final width depends on `w` itself (`pre-wrap` trailing spaces). Any width in the range makes the
//!   same comparisons in the same binary searches, so it gets the same lines. A leaf wrapped at `w`
//!   and shrunk to `ceil(widest line)` (or a width that went through f32) draws the measured lines.
//!
//! Bounded: the unconstrained lines plus the [`MAX_RANGES`] most recently used definite ranges.
//! With caching off ([`crate::set_caching`]) every request runs a fresh greedy pass.

use std::sync::{Arc, Mutex};

use crate::counters::{self, LINE_BREAKS, LINE_CACHE_HITS};
use crate::layout::{Line, TextLayout};
use crate::style::WhiteSpace;

/// Definite-width results kept per layout (most recently used first).
pub const MAX_RANGES: usize = 8;

/// One greedy pass: its lines and the width range they are valid for.
pub(crate) struct Broken {
    /// Final lines (what `lines` returns).
    pub lines: Vec<Line>,
    /// The width each line was fitted with (before trailing-space policy), per line.
    pub fit: Vec<f64>,
    /// Widest accepted candidate (0 when none).
    pub accepted: f64,
    /// Narrowest rejected candidate (infinity when none).
    pub rejected: f64,
    /// Widest fit measure ([`TextLayout::fit_measure`]) of the lines of a pass without a width:
    /// a wrapping block keeps these lines at any width at least this.
    pub widest_measure: f64,
}

impl Broken {
    pub(crate) fn new() -> Self {
        Broken { lines: Vec::new(), fit: Vec::new(), accepted: 0.0, rejected: f64::INFINITY, widest_measure: 0.0 }
    }

    /// Records a candidate comparison of the greedy pass.
    pub(crate) fn probe(&mut self, width: f64, fits: bool) {
        if fits {
            self.accepted = self.accepted.max(width);
        } else {
            self.rejected = self.rejected.min(width);
        }
    }

    /// Records a finished line: `fit` is the width it was fitted with, `line.width` its final
    /// width at `max_width`. At a definite width `w` a final width can depend on `w` (`pre-wrap`
    /// preserved spaces hang by the overflow: `max(min(full, w), fit)`), so the range narrows to
    /// keep it: a final width equal to `w` holds at `w` only (it may be clamped there, or sit on
    /// the boundary where a wider box would show more of the spaces); one above its fit width
    /// (all spaces shown) holds from that width up; one wider than `w` (a line accepted within the
    /// layout unit LayoutNG allows past the width, or one that overflows) holds below it only, as
    /// from that width on the spaces could show.
    pub(crate) fn note_final(&mut self, line: Line, fit: f64, max_width: Option<f64>) {
        if let Some(w) = max_width {
            if line.width > w {
                self.rejected = self.rejected.min(line.width);
            } else if line.width == w {
                self.accepted = self.accepted.max(w);
                self.rejected = self.rejected.min(w.next_up());
            } else if line.width != fit {
                self.accepted = self.accepted.max(line.width);
            }
        }
        self.lines.push(line);
        self.fit.push(fit);
    }
}

struct Range {
    lo: f64,
    hi: f64,
    lines: Arc<[Line]>,
}

struct Unconstrained {
    lines: Arc<[Line]>,
    /// The same breaks with their fit widths (the definite-width result when no final width
    /// depends on the width).
    fitted: Arc<[Line]>,
    /// Widest fit measure: the greedy pass at a width at least this accepts every hard line.
    widest: f64,
    /// Whether final widths at a definite width must be re-derived (`pre-wrap` hard-line ends).
    derive: bool,
}

#[derive(Default)]
struct Inner {
    unconstrained: Option<Unconstrained>,
    ranges: Vec<Range>,
}

#[derive(Default)]
pub(crate) struct LineCache(Mutex<Inner>);

impl TextLayout {
    /// The lines for a max width (None = never wrap), from the cache when this width class was
    /// broken before. Shared with [`TextLayout::draw`], so painting never breaks lines again.
    pub fn cached_lines(&self, max_width: Option<f64>) -> Arc<[Line]> {
        if !counters::caching() || max_width.is_some_and(f64::is_nan) {
            LINE_BREAKS.add();
            return self.break_lines(max_width).lines.into();
        }
        let width = max_width;
        let mut inner = self.line_cache.0.lock().unwrap_or_else(|e| e.into_inner());
        let u = match &inner.unconstrained {
            Some(u) => {
                if width.is_none() {
                    LINE_CACHE_HITS.add();
                }
                u
            }
            None => {
                LINE_BREAKS.add();
                let b = self.break_lines(None);
                let fitted: Arc<[Line]> = b.lines.iter().zip(&b.fit).map(|(l, &width)| Line { width, ..*l }).collect();
                let widest = b.widest_measure;
                let derive = self.block().white_space == WhiteSpace::PreWrap;
                inner.unconstrained.insert(Unconstrained { lines: b.lines.into(), fitted, widest, derive })
            }
        };
        let Some(w) = width else { return u.lines.clone() };
        // A block that does not wrap keeps its hard lines at any width.
        if u.widest <= w || !self.block().white_space.wraps() {
            LINE_CACHE_HITS.add();
            if !u.derive {
                return u.fitted.clone();
            }
            // pre-wrap: a line ending at a hard break hangs its preserved trailing spaces by what
            // overflows `w` (the unconstrained width keeps them all).
            let text = self.utf16();
            return u
                .lines
                .iter()
                .zip(u.fitted.iter())
                .map(|(full, fit)| {
                    let hard = full.end == text.len() || text[full.end - 1] == 0x0A;
                    Line { width: if hard { full.width.min(w).max(fit.width) } else { fit.width }, ..*fit }
                })
                .collect();
        }
        if let Some(i) = inner.ranges.iter().position(|r| r.lo <= w && w < r.hi) {
            LINE_CACHE_HITS.add();
            let r = inner.ranges.remove(i);
            let lines = r.lines.clone();
            inner.ranges.insert(0, r);
            return lines;
        }
        LINE_BREAKS.add();
        let b = self.break_lines(Some(w));
        let lines: Arc<[Line]> = b.lines.into();
        inner.ranges.insert(0, Range { lo: b.accepted, hi: b.rejected, lines: lines.clone() });
        inner.ranges.truncate(MAX_RANGES);
        lines
    }
}
