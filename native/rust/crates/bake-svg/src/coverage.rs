//! An approximation of Chromium's path coverage, kept for clip paths and dashed / hairline
//! strokes; fills and plain strokes use the exact port in `skia::aaa`. Analytic AA
//! (`SkScan_AAAPath.cpp`), which tiny-skia (a port of the older 4x4 supersampler) does not have.
//! tiny-skia's own fill left 2.5–6% of Lucide / Heroicons pixels more than 12 levels off.
//!
//! What analytic AA does, and this module with it:
//! - Edges are built in device space (`SkAnalyticEdge`): line end points keep x to 1/256 px and
//!   have y snapped to the nearest quarter pixel (`SnapY`), so every edge runs between quarter
//!   scanlines. (A probe in Chromium 159: a path edge at y = 0.3 covers its row by 0.75, at 0.1
//!   not at all, at 0.6 by half.)
//! - Quadratics and cubics are chopped at their y extrema and flattened into 2^shift lines, the
//!   shift from the control polygon's deviation in 1/256 px units (`SkQuadraticEdge` /
//!   `SkCubicEdge::setCubicWithoutUpdate`, `diff_to_shift`, `cubic_delta_from_line`); each
//!   point's y is snapped as above (a quadratic step of 2 px or more snaps to a whole pixel,
//!   moving x along the step: `SkAnalyticQuadraticEdge::updateQuadratic`).
//! - Coverage is the exact area between the edges in each quarter-pixel band (trapezoids), by
//!   winding (non-zero or even-odd).
//!
//! The band areas are accumulated as signed areas right of each inside span's left and right
//! edge (exact for straight edges), then summed along the row.

use tiny_skia::{FillRule, Path, PathSegment, Point};

/// Quarter-pixel bands per row (`kDefaultAccuracy` = 2).
const BANDS: usize = 4;

#[derive(Clone, Copy)]
struct Edge {
    /// Top and bottom in local px (multiples of 1/4), top < bottom.
    x_top: f64,
    y_top: f64,
    x_bot: f64,
    y_bot: f64,
    winding: i32,
}

/// Coverage of a device-space path over the pixel rectangle `x0..x1` x `y0..y1`.
pub(crate) struct Coverage {
    x0: i32,
    y0: i32,
    w: usize,
    h: usize,
    edges: Vec<Edge>,
    /// An axis-aligned rectangle (l, t, r, b), covered by exact area without snapping.
    rect: Option<(f64, f64, f64, f64)>,
}

fn snap_y(y: f64) -> f64 {
    ((y + 0.125) * 4.0).floor() / 4.0
}

fn snap_x(x: f64) -> f64 {
    (x * 256.0).round() / 256.0
}

/// Skia's fixed-point scale for edge set-up: FDot6 at 4x (1/256 px).
fn fixed(v: f32) -> i32 {
    (v as f64 * 256.0) as i32
}

fn cheap_distance(dx: i32, dy: i32) -> i32 {
    let (dx, dy) = (dx.abs(), dy.abs());
    if dx > dy { dx + (dy >> 1) } else { dy + (dx >> 1) }
}

fn diff_to_shift(dx: i32, dy: i32) -> u32 {
    let dist = (cheap_distance(dx, dy) + (1 << 4)) >> 5;
    (32 - (dist as u32).leading_zeros()) >> 1
}

fn cubic_delta_from_line(a: i32, b: i32, c: i32, d: i32) -> i32 {
    let a = a as i64;
    let (b, c, d) = (b as i64, c as i64, d as i64);
    let one_third = ((a * 8 - b * 15 + 6 * c + d) * 19) >> 9;
    let two_third = ((a + 6 * b - c * 15 + d * 8) * 19) >> 9;
    one_third.abs().max(two_third.abs()) as i32
}

const MAX_COEFF_SHIFT: u32 = 6;

impl Coverage {
    pub(crate) fn new(x0: i32, y0: i32, x1: i32, y1: i32) -> Self {
        let w = (x1 - x0).max(0) as usize;
        let h = (y1 - y0).max(0) as usize;
        Self { x0, y0, w, h, edges: Vec::new(), rect: None }
    }

    /// Skia's `drawRect` coverage of the device rectangle `r` (l, t, r, b) over the pixels
    /// `x0..x1` x `y0..y1`: the exact area, edges not snapped.
    pub(crate) fn rect(x0: i32, y0: i32, x1: i32, y1: i32, r: (f64, f64, f64, f64)) -> Self {
        Self { rect: Some(r), ..Self::new(x0, y0, x1, y1) }
    }

    pub(crate) fn bounds(&self) -> (i32, i32, i32, i32) {
        (self.x0, self.y0, self.x0 + self.w as i32, self.y0 + self.h as i32)
    }

    pub(crate) fn path(&mut self, path: &Path) {
        let mut start = Point::zero();
        let mut last = Point::zero();
        for seg in path.segments() {
            match seg {
                PathSegment::MoveTo(p) => {
                    if last != start {
                        self.line(last, start);
                    }
                    start = p;
                    last = p;
                }
                PathSegment::LineTo(p) => {
                    self.line(last, p);
                    last = p;
                }
                PathSegment::QuadTo(c, p) => {
                    for q in chop_quad_y(last, c, p) {
                        self.quad(q);
                    }
                    last = p;
                }
                PathSegment::CubicTo(c1, c2, p) => {
                    for c in chop_cubic_y(last, c1, c2, p) {
                        self.cubic(c);
                    }
                    last = p;
                }
                PathSegment::Close => {
                    if last != start {
                        self.line(last, start);
                    }
                    last = start;
                }
            }
        }
        if last != start {
            self.line(last, start);
        }
    }

    /// A device-space bake-svg path: conics become quadratics as Skia's edge builder makes them
    /// (`SkAutoConicToQuads`, tolerance 1/4 px).
    pub(crate) fn svg_path(&mut self, path: &crate::Path) {
        use crate::PathCommand::*;
        let pt = |p: crate::Point| Point::from_xy(p.x as f32, p.y as f32);
        let mut start = crate::Point::ZERO;
        let mut last = crate::Point::ZERO;
        for &c in path.commands() {
            match c {
                MoveTo(p) => {
                    if last != start {
                        self.line(pt(last), pt(start));
                    }
                    start = p;
                    last = p;
                }
                LineTo(p) => {
                    self.line(pt(last), pt(p));
                    last = p;
                }
                QuadTo { control, end } => {
                    for q in chop_quad_y(pt(last), pt(control), pt(end)) {
                        self.quad(q);
                    }
                    last = end;
                }
                CubicTo { control1, control2, end } => {
                    for q in chop_cubic_y(pt(last), pt(control1), pt(control2), pt(end)) {
                        self.cubic(q);
                    }
                    last = end;
                }
                ConicTo { control, end, weight } => {
                    let mut from = last;
                    for (c, e) in crate::path::conic_quads(last, control, end, weight, 0.25) {
                        for q in chop_quad_y(pt(from), pt(c), pt(e)) {
                            self.quad(q);
                        }
                        from = e;
                    }
                    last = end;
                }
                Close => {
                    if last != start {
                        self.line(pt(last), pt(start));
                    }
                    last = start;
                }
            }
        }
        if last != start {
            self.line(pt(last), pt(start));
        }
    }

    fn local(&self, p: Point) -> (f64, f64) {
        (p.x as f64 - self.x0 as f64, p.y as f64 - self.y0 as f64)
    }

    /// An edge between two points already snapped (x to 1/256, y to 1/4).
    fn push(&mut self, (xa, ya): (f64, f64), (xb, yb): (f64, f64)) {
        if ya == yb || !(xa.is_finite() && ya.is_finite() && xb.is_finite() && yb.is_finite()) {
            return;
        }
        let e = if ya < yb {
            Edge { x_top: xa, y_top: ya, x_bot: xb, y_bot: yb, winding: 1 }
        } else {
            Edge { x_top: xb, y_top: yb, x_bot: xa, y_bot: ya, winding: -1 }
        };
        self.edges.push(e);
    }

    fn line(&mut self, a: Point, b: Point) {
        let (ax, ay) = self.local(a);
        let (bx, by) = self.local(b);
        self.push((snap_x(ax), snap_y(ay)), (snap_x(bx), snap_y(by)));
    }

    /// A quadratic monotonic in y (`SkAnalyticQuadraticEdge`).
    fn quad(&mut self, [p0, p1, p2]: [Point; 3]) {
        let (fx0, fy0, fx1, fy1, fx2, fy2) = (fixed(p0.x), fixed(p0.y), fixed(p1.x), fixed(p1.y), fixed(p2.x), fixed(p2.y));
        // Zero height in quarter pixels: no edge.
        if (fy0 + 32) >> 6 == (fy2 + 32) >> 6 {
            return;
        }
        let dx = ((fx1 << 1) - fx0 - fx2) >> 2;
        let dy = ((fy1 << 1) - fy0 - fy2) >> 2;
        let shift = diff_to_shift(dx, dy).clamp(1, MAX_COEFF_SHIFT);
        let n = 1usize << shift;
        let (a, b, c) = (self.local(p0), self.local(p1), self.local(p2));
        let at = |t: f64| {
            let u = 1.0 - t;
            (u * u * a.0 + 2.0 * u * t * b.0 + t * t * c.0, u * u * a.1 + 2.0 * u * t * b.1 + t * t * c.1)
        };
        let down = c.1 >= a.1;
        let last = (snap_x(c.0), snap_y(c.1));
        let mut prev = (snap_x(a.0), snap_y(a.1));
        let mut raw_prev = a;
        for i in 1..=n {
            let p = if i == n {
                last
            } else {
                let (x, y) = at(i as f64 / n as f64);
                let step = (y - raw_prev.1).abs();
                raw_prev = (x, y);
                let pin = |s: f64| if down { s.min(last.1) } else { s.max(last.1) };
                if step >= 2.0 {
                    let sy = pin(y.round());
                    let slope = if y != prev.1 { (x - prev.0) / (y - prev.1) } else { 0.0 };
                    (snap_x(x - slope * (y - sy)), sy)
                } else {
                    (snap_x(x), pin(snap_y(y)))
                }
            };
            self.push(prev, p);
            prev = p;
        }
    }

    /// A cubic monotonic in y (`SkAnalyticCubicEdge`).
    fn cubic(&mut self, [p0, p1, p2, p3]: [Point; 4]) {
        let f = |p: Point| (fixed(p.x), fixed(p.y));
        let ((x0, y0), (x1, y1), (x2, y2), (x3, y3)) = (f(p0), f(p1), f(p2), f(p3));
        if (y0 + 32) >> 6 == (y3 + 32) >> 6 {
            return;
        }
        let dx = cubic_delta_from_line(x0, x1, x2, x3);
        let dy = cubic_delta_from_line(y0, y1, y2, y3);
        let shift = (diff_to_shift(dx, dy) + 1).min(MAX_COEFF_SHIFT);
        let n = 1usize << shift;
        let (a, b, c, d) = (self.local(p0), self.local(p1), self.local(p2), self.local(p3));
        let at = |t: f64| {
            let u = 1.0 - t;
            let (k0, k1, k2, k3) = (u * u * u, 3.0 * u * u * t, 3.0 * u * t * t, t * t * t);
            (k0 * a.0 + k1 * b.0 + k2 * c.0 + k3 * d.0, k0 * a.1 + k1 * b.1 + k2 * c.1 + k3 * d.1)
        };
        let down = d.1 >= a.1;
        let last = (snap_x(d.0), snap_y(d.1));
        let mut prev = (snap_x(a.0), snap_y(a.1));
        for i in 1..=n {
            let p = if i == n {
                last
            } else {
                let (x, y) = at(i as f64 / n as f64);
                let sy = snap_y(y);
                let sy = if down { sy.max(prev.1).min(last.1) } else { sy.min(prev.1).max(last.1) };
                (snap_x(x), sy)
            };
            self.push(prev, p);
            prev = p;
        }
    }

    /// Writes coverage (0...255) into `out` (a `stride`-wide 8-bit buffer covering the whole
    /// target) and returns whether any pixel is covered.
    pub(crate) fn write(&mut self, rule: FillRule, out: &mut [u8], stride: usize) -> bool {
        let (w, h) = (self.w, self.h);
        if let Some((l, t, r, b)) = self.rect {
            let span = |lo: f64, hi: f64, i: i32| ((i + 1) as f64).min(hi) - (i as f64).max(lo);
            let mut any = false;
            for y in 0..h as i32 {
                let cy = span(t, b, self.y0 + y).clamp(0.0, 1.0);
                let base = (self.y0 + y) as usize * stride + self.x0 as usize;
                for x in 0..w as i32 {
                    let cx = span(l, r, self.x0 + x).clamp(0.0, 1.0);
                    let a = (cx * cy * 255.0 + 0.5) as u8;
                    out[base + x as usize] = a;
                    any |= a != 0;
                }
            }
            return any;
        }
        if w == 0 || h == 0 || self.edges.is_empty() {
            return false;
        }
        self.edges.sort_by(|a, b| a.y_top.partial_cmp(&b.y_top).unwrap());
        let mut acc = vec![0f32; w + 2];
        let mut active: Vec<usize> = Vec::new();
        let mut cut: Vec<(f64, f64, f64, i32)> = Vec::new();
        let mut next = 0;
        let mut any = false;
        let wf = w as f64;
        let band = 1.0 / BANDS as f64;
        for r in 0..h {
            acc.iter_mut().for_each(|v| *v = 0.0);
            for b in 0..BANDS {
                let top = r as f64 + b as f64 * band;
                let bot = top + band;
                let mid = top + band / 2.0;
                while next < self.edges.len() && self.edges[next].y_top < bot {
                    active.push(next);
                    next += 1;
                }
                active.retain(|&e| self.edges[e].y_bot > top);
                cut.clear();
                for &e in &active {
                    let Edge { x_top, y_top, x_bot, y_bot, winding } = self.edges[e];
                    if y_top > mid || y_bot < mid {
                        continue;
                    }
                    let x_at = |y: f64| x_top + (x_bot - x_top) * (y - y_top) / (y_bot - y_top);
                    cut.push((x_at(mid), x_at(top), x_at(bot), winding));
                }
                if cut.is_empty() {
                    continue;
                }
                cut.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap());
                let mut winding = 0;
                for &(_, xt, xb, d) in &cut {
                    let was = inside(winding, rule);
                    winding += d;
                    let is = inside(winding, rule);
                    if was != is {
                        // Entering a span adds the area right of this edge; leaving takes it away.
                        let sign = if is { 1.0 } else { -1.0 };
                        area_right(&mut acc, xt.clamp(0.0, wf), xb.clamp(0.0, wf), (band * sign) as f32);
                    }
                }
            }
            let base = (self.y0 as usize + r) * stride + self.x0 as usize;
            let mut sum = 0.0f32;
            for c in 0..w {
                sum += acc[c];
                let a = (sum.clamp(0.0, 1.0) * 255.0 + 0.5) as u8;
                out[base + c] = a;
                any |= a != 0;
            }
        }
        any
    }
}

fn inside(winding: i32, rule: FillRule) -> bool {
    match rule {
        FillRule::Winding => winding != 0,
        FillRule::EvenOdd => winding & 1 == 1,
    }
}

/// Adds, as differences along the row, `d` times the area right of a straight edge from x `xa`
/// (band top) to `xb` (band bottom) in a band of unit height: after the running sum, each pixel
/// holds `d` times the share of it right of the edge.
fn area_right(acc: &mut [f32], xa: f64, xb: f64, d: f32) {
    let (x0, x1) = if xa < xb { (xa, xb) } else { (xb, xa) };
    let i0 = x0.floor() as usize;
    let i1 = x1.ceil() as usize;
    if i1 <= i0 + 1 {
        // Within one pixel: the share right of the edge's mean x.
        let m = (0.5 * (x0 + x1) - i0 as f64) as f32;
        acc[i0] += d * (1.0 - m);
        acc[i0 + 1] += d * m;
        return;
    }
    // Across pixels: the covered share grows linearly from x0 to x1.
    let s = (1.0 / (x1 - x0)) as f32;
    let f0 = (x0 - i0 as f64) as f32;
    let a0 = 0.5 * s * (1.0 - f0) * (1.0 - f0);
    let f1 = (x1 - i1 as f64 + 1.0) as f32;
    let am = 0.5 * s * f1 * f1;
    acc[i0] += d * a0;
    if i1 == i0 + 2 {
        acc[i0 + 1] += d * (1.0 - a0 - am);
    } else {
        let a1 = s * (1.5 - f0);
        acc[i0 + 1] += d * (a1 - a0);
        for v in &mut acc[i0 + 2..i1 - 1] {
            *v += d * s;
        }
        let a2 = a1 + (i1 - i0 - 3) as f32 * s;
        acc[i1 - 1] += d * (1.0 - a2 - am);
    }
    acc[i1] += d * am;
}

fn lerp(a: Point, b: Point, t: f32) -> Point {
    Point::from_xy(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
}

/// Splits a quadratic at its y extremum (`SkChopQuadAtYExtrema`).
fn chop_quad_y(p0: Point, p1: Point, p2: Point) -> Vec<[Point; 3]> {
    let denom = p0.y - 2.0 * p1.y + p2.y;
    let t = if denom != 0.0 { (p0.y - p1.y) / denom } else { -1.0 };
    if t > 0.0 && t < 1.0 && (p1.y - p0.y) * (p2.y - p1.y) < 0.0 {
        let a = lerp(p0, p1, t);
        let b = lerp(p1, p2, t);
        let m = lerp(a, b, t);
        // Flat at the extremum: both halves meet there with a horizontal tangent.
        let a = Point::from_xy(a.x, m.y);
        let b = Point::from_xy(b.x, m.y);
        vec![[p0, a, m], [m, b, p2]]
    } else {
        // Not monotonic only by float noise: pin the control point (as Skia).
        let mut c = p1;
        if (c.y - p0.y) * (p2.y - c.y) < 0.0 {
            c.y = if (c.y - p0.y).abs() < (c.y - p2.y).abs() { p0.y } else { p2.y };
        }
        vec![[p0, c, p2]]
    }
}

/// Splits a cubic at its y extrema (`SkChopCubicAtYExtrema`).
fn chop_cubic_y(p0: Point, p1: Point, p2: Point, p3: Point) -> Vec<[Point; 4]> {
    // dy/dt = 3 (a t^2 + 2 b t + c)
    let a = (-p0.y + 3.0 * p1.y - 3.0 * p2.y + p3.y) as f64;
    let b = (p0.y - 2.0 * p1.y + p2.y) as f64;
    let c = (p1.y - p0.y) as f64;
    let mut ts: Vec<f64> = Vec::new();
    if a.abs() < 1e-12 {
        if b != 0.0 {
            ts.push(-c / (2.0 * b));
        }
    } else {
        let disc = b * b - a * c;
        if disc >= 0.0 {
            let r = disc.sqrt();
            ts.push((-b - r) / a);
            ts.push((-b + r) / a);
        }
    }
    ts.retain(|t| *t > 1e-6 && *t < 1.0 - 1e-6);
    ts.sort_by(|x, y| x.partial_cmp(y).unwrap());
    ts.dedup();
    let mut out = Vec::new();
    let mut cur = [p0, p1, p2, p3];
    let mut consumed = 0.0;
    for t in ts {
        let local = ((t - consumed) / (1.0 - consumed)) as f32;
        let [a0, a1, a2, a3] = cur;
        let ab = lerp(a0, a1, local);
        let bc = lerp(a1, a2, local);
        let cd = lerp(a2, a3, local);
        let abc = lerp(ab, bc, local);
        let bcd = lerp(bc, cd, local);
        let m = lerp(abc, bcd, local);
        // Flat at the extremum, as Skia's chop forces.
        let abc = Point::from_xy(abc.x, m.y);
        let bcd = Point::from_xy(bcd.x, m.y);
        out.push([a0, ab, abc, m]);
        cur = [m, bcd, cd, a3];
        consumed = t;
    }
    out.push(cur);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use tiny_skia::PathBuilder;

    fn cov(path: &Path, w: i32, h: i32) -> Vec<u8> {
        let mut c = Coverage::new(0, 0, w, h);
        c.path(path);
        let mut out = vec![0; (w * h) as usize];
        c.write(FillRule::Winding, &mut out, w as usize);
        out
    }

    fn poly(points: &[(f32, f32)]) -> Path {
        let mut b = PathBuilder::new();
        b.move_to(points[0].0, points[0].1);
        for p in &points[1..] {
            b.line_to(p.0, p.1);
        }
        b.close();
        b.finish().unwrap()
    }

    #[test]
    fn chromium_probes() {
        // What Chromium 159 draws (black on white, 255 - gray), see the module docs.
        let row0 = |y: f32| cov(&poly(&[(0.0, y), (8.0, y), (8.0, 8.0), (0.0, 7.9)]), 8, 8)[0];
        assert_eq!(row0(0.3), 191);
        assert_eq!(row0(0.1), 255);
        assert_eq!(row0(0.6), 128);
        let diag = cov(&poly(&[(0.0, 0.0), (8.0, 2.0), (8.0, 8.0), (0.0, 8.0)]), 8, 8);
        assert_eq!(&diag[..8], &[223, 159, 96, 32, 0, 0, 0, 0]);
        let steep = cov(&poly(&[(0.0, 0.0), (1.0, 8.0), (8.0, 8.0), (8.0, 0.0)]), 8, 8);
        assert_eq!((0..8).map(|y| steep[y * 8]).collect::<Vec<_>>(), [239, 207, 175, 143, 112, 80, 48, 16]);
    }

    #[test]
    fn overlapping_contours_count_once() {
        let mut b = PathBuilder::new();
        b.push_rect(tiny_skia::Rect::from_ltrb(0.0, 0.0, 2.0, 1.0).unwrap());
        b.push_rect(tiny_skia::Rect::from_ltrb(0.5, 0.0, 2.0, 1.0).unwrap());
        assert_eq!(cov(&b.finish().unwrap(), 3, 1), vec![255, 255, 0]);
    }
}
