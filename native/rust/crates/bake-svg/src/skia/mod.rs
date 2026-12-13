//! A port of the parts of Skia (as Chromium builds it: `SK_SUPPORT_LEGACY_CONIC_CHOP`, no
//! `SK_RASTERIZE_EVEN_ROUNDING`) that decide which pixels an SVG shape covers on the CPU:
//! `SkPathBuilder` (the shapes Blink adds, the SVG `arcTo`), `SkStroke` (`stroke.rs`),
//! `SkGeometry` (`geometry.rs`) and analytic AA (`SkScan_AAAPath`, `SkAnalyticEdge`,
//! `SkEdgeBuilder`: `aaa.rs`). Everything is `f32` with Skia's order of operations, and fixed
//! point where Skia uses it, so the coverage is Chromium's to the bit.

// Without the rasterizer only Blink's geometry (paths, shapes) is used.
#![cfg_attr(not(feature = "raster"), allow(dead_code))]

#[cfg(feature = "raster")]
pub(crate) mod aaa;
pub(crate) mod blink;
#[cfg(feature = "raster")]
pub(crate) mod geometry;
#[cfg(feature = "raster")]
pub(crate) mod stroke;

use core::ops::{Add, Mul, Neg, Sub};

pub(crate) const NEARLY_ZERO: f32 = 1.0 / 4096.0;
pub(crate) const ROOT2_OVER2: f32 = 0.707_106_781;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Pt {
    pub x: f32,
    pub y: f32,
}

impl Pt {
    pub const fn new(x: f32, y: f32) -> Self {
        Self { x, y }
    }
    pub fn dot(self, o: Pt) -> f32 {
        self.x * o.x + self.y * o.y
    }
    pub fn cross(self, o: Pt) -> f32 {
        self.x * o.y - self.y * o.x
    }
    pub fn is_zero(self) -> bool {
        self.x == 0.0 && self.y == 0.0
    }
    pub fn is_finite(self) -> bool {
        (self.x * 0.0 * self.y).is_finite()
    }
    pub fn length_sqd(self) -> f32 {
        self.dot(self)
    }
    /// `SkPointPriv::DistanceToSqd`.
    pub fn distance_sqd(self, o: Pt) -> f32 {
        let dx = self.x - o.x;
        let dy = self.y - o.y;
        dx * dx + dy * dy
    }
    /// `SkPoint::setLength(x, y, length)`: double math, then `float *= double`.
    pub fn with_length(x: f32, y: f32, length: f32) -> Option<Pt> {
        let (xx, yy) = (x as f64, y as f64);
        let dmag = (xx * xx + yy * yy).sqrt();
        let dscale = length as f64 / dmag;
        let nx = (x as f64 * dscale) as f32;
        let ny = (y as f64 * dscale) as f32;
        if !(nx * 0.0 * ny).is_finite() || (nx == 0.0 && ny == 0.0) {
            return None;
        }
        Some(Pt::new(nx, ny))
    }
    /// `SkPoint::setLength`: false (and zero) when it cannot.
    pub fn set_length(&mut self, length: f32) -> bool {
        match Pt::with_length(self.x, self.y, length) {
            Some(p) => {
                *self = p;
                true
            }
            None => {
                *self = Pt::default();
                false
            }
        }
    }
    pub fn scale(self, s: f32) -> Pt {
        Pt::new(self.x * s, self.y * s)
    }
    /// `SkPointPriv::RotateCCW`.
    pub fn rotate_ccw(self) -> Pt {
        Pt::new(self.y, -self.x)
    }
    /// `SkPointPriv::RotateCW`.
    pub fn rotate_cw(self) -> Pt {
        Pt::new(-self.y, self.x)
    }
    /// `SkPointPriv::CanNormalize`.
    pub fn can_normalize(dx: f32, dy: f32) -> bool {
        dx.is_finite() && dy.is_finite() && (dx != 0.0 || dy != 0.0)
    }
    /// `SkPointPriv::EqualsWithinTolerance`.
    pub fn equals_within(self, o: Pt, tol: f32) -> bool {
        (self.x - o.x).abs() <= tol && (self.y - o.y).abs() <= tol
    }
    pub fn equals_within_default(self, o: Pt) -> bool {
        !Pt::can_normalize(self.x - o.x, self.y - o.y)
    }
}

impl Add for Pt {
    type Output = Pt;
    fn add(self, o: Pt) -> Pt {
        Pt::new(self.x + o.x, self.y + o.y)
    }
}
impl Sub for Pt {
    type Output = Pt;
    fn sub(self, o: Pt) -> Pt {
        Pt::new(self.x - o.x, self.y - o.y)
    }
}
impl Neg for Pt {
    type Output = Pt;
    fn neg(self) -> Pt {
        Pt::new(-self.x, -self.y)
    }
}
impl Mul<f32> for Pt {
    type Output = Pt;
    fn mul(self, s: f32) -> Pt {
        Pt::new(self.x * s, self.y * s)
    }
}

/// An affine `SkMatrix` (no perspective).
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Matrix {
    pub sx: f32,
    pub kx: f32,
    pub tx: f32,
    pub ky: f32,
    pub sy: f32,
    pub ty: f32,
}

impl Matrix {
    pub const IDENTITY: Matrix = Matrix { sx: 1.0, kx: 0.0, tx: 0.0, ky: 0.0, sy: 1.0, ty: 0.0 };

    pub fn scale_translate(sx: f32, sy: f32, tx: f32, ty: f32) -> Matrix {
        Matrix { sx, kx: 0.0, tx, ky: 0.0, sy, ty }
    }
    /// `SkMatrix::setSinCos(sin, cos)`.
    pub fn sin_cos(sin: f32, cos: f32) -> Matrix {
        Matrix { sx: cos, kx: -sin, tx: 0.0, ky: sin, sy: cos, ty: 0.0 }
    }
    /// `SkMatrix::setRotate(degrees)`.
    pub fn rotate(degrees: f32) -> Matrix {
        let rad = degrees * (core::f32::consts::PI / 180.0);
        Matrix::sin_cos(sin_snap(rad), cos_snap(rad))
    }
    pub fn is_identity(&self) -> bool {
        *self == Matrix::IDENTITY
    }
    fn is_scale_translate(&self) -> bool {
        self.kx == 0.0 && self.ky == 0.0
    }
    /// `SkMatrix::setConcat(a, b)` (a after b).
    pub fn concat(a: &Matrix, b: &Matrix) -> Matrix {
        if a.is_identity() {
            return *b;
        }
        if b.is_identity() {
            return *a;
        }
        if a.is_scale_translate() && b.is_scale_translate() {
            return Matrix::scale_translate(a.sx * b.sx, a.sy * b.sy, a.sx * b.tx + a.tx, a.sy * b.ty + a.ty);
        }
        let mam = |a: f32, b: f32, c: f32, d: f32| (a as f64 * b as f64 + c as f64 * d as f64) as f32;
        Matrix {
            sx: mam(a.sx, b.sx, a.kx, b.ky),
            kx: mam(a.sx, b.kx, a.kx, b.sy),
            tx: mam(a.sx, b.tx, a.kx, b.ty) + a.tx,
            ky: mam(a.ky, b.sx, a.sy, b.ky),
            sy: mam(a.ky, b.kx, a.sy, b.sy),
            ty: mam(a.ky, b.tx, a.sy, b.ty) + a.ty,
        }
    }
    /// `preScale(sx, sy)` as Skia does it (blind multiplies).
    pub fn pre_scale(&mut self, sx: f32, sy: f32) {
        if sx == 1.0 && sy == 1.0 {
            return;
        }
        self.sx *= sx;
        self.ky *= sx;
        self.kx *= sy;
        self.sy *= sy;
    }
    /// `mapPoints`: `x * sx + y * kx + tx` (the affine form; equal to Skia's scale and translate
    /// forms for those matrices).
    pub fn map(&self, p: Pt) -> Pt {
        if self.is_scale_translate() {
            return Pt::new(p.x * self.sx + self.tx, p.y * self.sy + self.ty);
        }
        Pt::new(p.x * self.sx + p.y * self.kx + self.tx, p.x * self.ky + p.y * self.sy + self.ty)
    }
}

fn sin_snap(rad: f32) -> f32 {
    let v = rad.sin();
    if v.abs() <= 1.0 / 65536.0 { 0.0 } else { v }
}

fn cos_snap(rad: f32) -> f32 {
    let v = rad.cos();
    if v.abs() <= 1.0 / 65536.0 { 0.0 } else { v }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Verb {
    Move,
    Line,
    Quad,
    Conic,
    Cubic,
    Close,
}

impl Verb {
    /// Points the verb adds (`SkPathPriv::PtsInVerb`).
    pub fn points(self) -> usize {
        match self {
            Verb::Move | Verb::Line => 1,
            Verb::Quad | Verb::Conic => 2,
            Verb::Cubic => 3,
            Verb::Close => 0,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Dir {
    Cw,
    Ccw,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum FillType {
    Winding,
    EvenOdd,
}

/// An `SkPathBuilder` (also the path it builds).
#[derive(Clone, Debug)]
pub(crate) struct SkPath {
    pub pts: Vec<Pt>,
    pub verbs: Vec<Verb>,
    pub weights: Vec<f32>,
    last_move: usize,
    pub fill: FillType,
    /// Known convex (a rect, oval or round rect added to an empty path; a 2-point stroke).
    pub known_convex: bool,
}

impl Default for SkPath {
    fn default() -> Self {
        Self::new()
    }
}

/// One segment of a path, with the points it spans (the previous point first).
#[derive(Clone, Copy, Debug)]
pub(crate) enum Seg {
    Move(Pt),
    Line(Pt, Pt),
    Quad([Pt; 3]),
    Conic([Pt; 3], f32),
    Cubic([Pt; 4]),
    Close,
}

/// A path's segments in order ([`SkPath::segs`]).
pub(crate) struct Segs<'a> {
    path: &'a SkPath,
    /// The next verb, point and weight.
    verb: usize,
    pt: usize,
    weight: usize,
    last: Pt,
}

impl Iterator for Segs<'_> {
    type Item = Seg;

    fn next(&mut self) -> Option<Seg> {
        let v = *self.path.verbs.get(self.verb)?;
        self.verb += 1;
        let pts = &self.path.pts;
        let pi = self.pt;
        Some(match v {
            Verb::Move => {
                self.last = pts[pi];
                self.pt += 1;
                Seg::Move(self.last)
            }
            Verb::Line => {
                let seg = Seg::Line(self.last, pts[pi]);
                self.last = pts[pi];
                self.pt += 1;
                seg
            }
            Verb::Quad => {
                let seg = Seg::Quad([self.last, pts[pi], pts[pi + 1]]);
                self.last = pts[pi + 1];
                self.pt += 2;
                seg
            }
            Verb::Conic => {
                let seg = Seg::Conic([self.last, pts[pi], pts[pi + 1]], self.path.weights[self.weight]);
                self.weight += 1;
                self.last = pts[pi + 1];
                self.pt += 2;
                seg
            }
            Verb::Cubic => {
                let seg = Seg::Cubic([self.last, pts[pi], pts[pi + 1], pts[pi + 2]]);
                self.last = pts[pi + 2];
                self.pt += 3;
                seg
            }
            Verb::Close => Seg::Close,
        })
    }

    fn size_hint(&self) -> (usize, Option<usize>) {
        let left = self.path.verbs.len() - self.verb;
        (left, Some(left))
    }
}

impl SkPath {
    pub fn new() -> Self {
        Self { pts: Vec::new(), verbs: Vec::new(), weights: Vec::new(), last_move: 0, fill: FillType::Winding, known_convex: false }
    }

    pub fn is_empty(&self) -> bool {
        self.verbs.is_empty()
    }

    pub fn last_pt(&self) -> Option<Pt> {
        self.pts.last().copied()
    }

    pub fn set_last_pt(&mut self, p: Pt) {
        if let Some(l) = self.pts.last_mut() {
            *l = p;
        }
    }

    fn ensure_move(&mut self) {
        if self.verbs.is_empty() {
            self.move_to(Pt::new(0.0, 0.0));
        } else if self.verbs.last() == Some(&Verb::Close) {
            self.move_to(self.pts[self.last_move]);
        }
    }

    pub fn move_to(&mut self, p: Pt) {
        if self.verbs.last() == Some(&Verb::Move) {
            *self.pts.last_mut().unwrap() = p;
        } else {
            self.last_move = self.pts.len();
            self.pts.push(p);
            self.verbs.push(Verb::Move);
        }
        self.known_convex = false;
    }

    pub fn line_to(&mut self, p: Pt) {
        self.ensure_move();
        self.pts.push(p);
        self.verbs.push(Verb::Line);
    }

    pub fn quad_to(&mut self, c: Pt, p: Pt) {
        self.ensure_move();
        self.pts.push(c);
        self.pts.push(p);
        self.verbs.push(Verb::Quad);
    }

    pub fn conic_to(&mut self, c: Pt, p: Pt, w: f32) {
        self.ensure_move();
        if w <= 0.0 {
            // `lineTo(pt2)` (ensureMove already done).
            self.pts.push(p);
            self.verbs.push(Verb::Line);
            return;
        }
        self.pts.push(c);
        self.pts.push(p);
        if w == 1.0 {
            self.verbs.push(Verb::Quad);
        } else if w.is_finite() {
            self.verbs.push(Verb::Conic);
            self.weights.push(w);
        } else {
            self.verbs.push(Verb::Line);
            self.verbs.push(Verb::Line);
        }
    }

    pub fn cubic_to(&mut self, c1: Pt, c2: Pt, p: Pt) {
        self.ensure_move();
        self.pts.push(c1);
        self.pts.push(c2);
        self.pts.push(p);
        self.verbs.push(Verb::Cubic);
    }

    pub fn close(&mut self) {
        if !self.verbs.is_empty() && self.verbs.last() != Some(&Verb::Close) {
            self.ensure_move();
            self.verbs.push(Verb::Close);
        }
    }

    fn is_empty_or_moves(&self) -> bool {
        self.verbs.iter().all(|v| *v == Verb::Move)
    }

    /// Segments in order (`SkPath::Iter` with forceClose false: no implicit close lines).
    pub fn segments(&self) -> Vec<Seg> {
        self.segs().collect()
    }

    /// [`SkPath::segments`] one at a time, without a list of them.
    pub fn segs(&self) -> Segs<'_> {
        Segs { path: self, verb: 0, pt: 0, weight: 0, last: Pt::default() }
    }

    /// `SkPath::Iter(path, forceClose = false)`: a close after a contour that does not end at
    /// its start first yields the closing line; a trailing move is dropped.
    pub fn iter_segments(&self) -> Vec<Seg> {
        let n = self.verbs.len();
        let mut out = Vec::with_capacity(n + 4);
        let mut move_to = Pt::default();
        let mut last = Pt::default();
        for (i, s) in self.segs().enumerate() {
            match s {
                Seg::Move(p) => {
                    if i + 1 == n {
                        break;
                    }
                    move_to = p;
                    last = p;
                    out.push(s);
                }
                Seg::Line(_, p) => {
                    last = p;
                    out.push(s);
                }
                Seg::Quad(q) | Seg::Conic(q, _) => {
                    last = q[2];
                    out.push(s);
                }
                Seg::Cubic(c) => {
                    last = c[3];
                    out.push(s);
                }
                Seg::Close => {
                    let nan = last.x.is_nan() || last.y.is_nan() || move_to.x.is_nan() || move_to.y.is_nan();
                    if last != move_to && !nan {
                        out.push(Seg::Line(last, move_to));
                    }
                    last = move_to;
                    out.push(Seg::Close);
                }
            }
        }
        out
    }

    /// `addRect(rect, dir, index)`.
    pub fn add_rect(&mut self, (l, t, r, b): (f32, f32, f32, f32), dir: Dir, index: usize) {
        let was_empty = self.is_empty_or_moves();
        let pts = [Pt::new(l, t), Pt::new(r, t), Pt::new(r, b), Pt::new(l, b)];
        let adv = if dir == Dir::Cw { 1 } else { 3 };
        let mut i = index % 4;
        self.move_to(pts[i]);
        for _ in 0..3 {
            i = (i + adv) % 4;
            self.line_to(pts[i]);
        }
        self.close();
        self.known_convex = was_empty;
    }

    /// `addOval(oval, dir, index)` (`SkPath::Oval` uses index 1).
    pub fn add_oval(&mut self, (l, t, r, b): (f32, f32, f32, f32), dir: Dir, index: usize) {
        let was_empty = self.is_empty_or_moves();
        let cx = midpoint(l, r);
        let cy = midpoint(t, b);
        let oval = [Pt::new(cx, t), Pt::new(r, cy), Pt::new(cx, b), Pt::new(l, cy)];
        let rect = [Pt::new(l, t), Pt::new(r, t), Pt::new(r, b), Pt::new(l, b)];
        let adv = if dir == Dir::Cw { 1 } else { 3 };
        let mut oi = index % 4;
        let mut ri = (index + if dir == Dir::Cw { 0 } else { 1 }) % 4;
        self.move_to(oval[oi]);
        for _ in 0..4 {
            ri = (ri + adv) % 4;
            oi = (oi + adv) % 4;
            self.conic_to(rect[ri], oval[oi], ROOT2_OVER2);
        }
        self.close();
        self.known_convex = was_empty;
    }

    /// `addRRect(rrect, dir, index)` for a simple round rect (one radius pair), after
    /// `SimplifyRRect` (rect / oval).
    pub fn add_rrect(&mut self, (l, t, r, b): (f32, f32, f32, f32), rx: f32, ry: f32, dir: Dir, index: usize) {
        let w = r - l;
        let h = b - t;
        if !(rx > 0.0 && ry > 0.0) {
            return self.add_rect((l, t, r, b), dir, (index + 1) / 2);
        }
        if rx + rx >= w && ry + ry >= h {
            return self.add_oval((l, t, r, b), dir, index / 2);
        }
        let was_empty = self.is_empty_or_moves();
        let rr = [
            Pt::new(l + rx, t),
            Pt::new(r - rx, t),
            Pt::new(r, t + ry),
            Pt::new(r, b - ry),
            Pt::new(r - rx, b),
            Pt::new(l + rx, b),
            Pt::new(l, b - ry),
            Pt::new(l, t + ry),
        ];
        let rect = [Pt::new(l, t), Pt::new(r, t), Pt::new(r, b), Pt::new(l, b)];
        let cw = dir == Dir::Cw;
        let starts_with_conic = (index & 1 == 1) == cw;
        let mut ri = index % 8;
        let radv = if cw { 1 } else { 7 };
        let mut ci = (index / 2 + if cw { 0 } else { 1 }) % 4;
        let cadv = if cw { 1 } else { 3 };
        self.move_to(rr[ri]);
        let next_r = |ri: &mut usize| {
            *ri = (*ri + radv) % 8;
            rr[*ri]
        };
        let next_c = |ci: &mut usize| {
            *ci = (*ci + cadv) % 4;
            rect[*ci]
        };
        if starts_with_conic {
            for _ in 0..3 {
                let c = next_c(&mut ci);
                let e = next_r(&mut ri);
                self.conic_to(c, e, ROOT2_OVER2);
                let p = next_r(&mut ri);
                self.line_to(p);
            }
            let c = next_c(&mut ci);
            let e = next_r(&mut ri);
            self.conic_to(c, e, ROOT2_OVER2);
        } else {
            for _ in 0..4 {
                let p = next_r(&mut ri);
                self.line_to(p);
                let c = next_c(&mut ci);
                let e = next_r(&mut ri);
                self.conic_to(c, e, ROOT2_OVER2);
            }
        }
        self.close();
        self.known_convex = was_empty;
    }

    /// `addRRect(rrect, dir, index)`'s general case (`SkRRect` of the complex or nine-patch type:
    /// per-corner radii top-left, top-right, bottom-right, bottom-left as (x, y)). The caller has
    /// already sent rect and oval round rects to [`Self::add_rect`] / [`Self::add_oval`].
    pub fn add_rrect_radii(&mut self, (l, t, r, b): (f32, f32, f32, f32), radii: [(f32, f32); 4], dir: Dir, index: usize) {
        let was_empty = self.is_empty_or_moves();
        let [ul, ur, lr, ll] = radii;
        // SkPath_RRectPointIterator
        let rr = [
            Pt::new(l + ul.0, t),
            Pt::new(r - ur.0, t),
            Pt::new(r, t + ur.1),
            Pt::new(r, b - lr.1),
            Pt::new(r - lr.0, b),
            Pt::new(l + ll.0, b),
            Pt::new(l, b - ll.1),
            Pt::new(l, t + ul.1),
        ];
        let rect = [Pt::new(l, t), Pt::new(r, t), Pt::new(r, b), Pt::new(l, b)];
        let cw = dir == Dir::Cw;
        let starts_with_conic = (index & 1 == 1) == cw;
        let mut ri = index % 8;
        let radv = if cw { 1 } else { 7 };
        let mut ci = (index / 2 + if cw { 0 } else { 1 }) % 4;
        let cadv = if cw { 1 } else { 3 };
        self.move_to(rr[ri]);
        let next_r = |ri: &mut usize| {
            *ri = (*ri + radv) % 8;
            rr[*ri]
        };
        let next_c = |ci: &mut usize| {
            *ci = (*ci + cadv) % 4;
            rect[*ci]
        };
        if starts_with_conic {
            for _ in 0..3 {
                let c = next_c(&mut ci);
                let e = next_r(&mut ri);
                self.conic_to(c, e, ROOT2_OVER2);
                let p = next_r(&mut ri);
                self.line_to(p);
            }
            let c = next_c(&mut ci);
            let e = next_r(&mut ri);
            self.conic_to(c, e, ROOT2_OVER2);
        } else {
            for _ in 0..4 {
                let p = next_r(&mut ri);
                self.line_to(p);
                let c = next_c(&mut ci);
                let e = next_r(&mut ri);
                self.conic_to(c, e, ROOT2_OVER2);
            }
        }
        self.close();
        self.known_convex = was_empty;
    }

    /// The SVG form of `SkPathBuilder::arcTo` (radii, x rotation, large arc, sweep, end).
    pub fn svg_arc_to(&mut self, rad: Pt, angle: f32, large: bool, sweep_cw: bool, end: Pt) {
        self.ensure_move();
        let start = *self.pts.last().unwrap();
        if rad.x == 0.0 || rad.y == 0.0 || start == end {
            return self.line_to(end);
        }
        let mut rx = rad.x.abs();
        let mut ry = rad.y.abs();
        let mid = (start - end) * 0.5;
        let rot = Matrix::rotate(-angle);
        let tm = rot.map(mid);
        let square_rx = rx * rx;
        let square_ry = ry * ry;
        let square_x = tm.x * tm.x;
        let square_y = tm.y * tm.y;
        let mut radii_scale = square_x / square_rx + square_y / square_ry;
        if radii_scale > 1.0 {
            radii_scale = radii_scale.sqrt();
            rx *= radii_scale;
            ry *= radii_scale;
        }
        // setScale(1 / rx, 1 / ry).preRotate(-angle)
        let mut pt = Matrix::concat(&Matrix::scale_translate(1.0 / rx, 1.0 / ry, 0.0, 0.0), &Matrix::rotate(-angle));
        if Matrix::rotate(-angle).is_identity() {
            pt = Matrix::scale_translate(1.0 / rx, 1.0 / ry, 0.0, 0.0);
        }
        let mut u0 = pt.map(start);
        let mut u1 = pt.map(end);
        let mut delta = u1 - u0;
        let d = delta.x * delta.x + delta.y * delta.y;
        let scale_sq = (1.0 / d - 0.25f32).max(0.0);
        let mut scale_factor = scale_sq.sqrt();
        if (!sweep_cw) != large {
            scale_factor = -scale_factor;
        }
        delta = delta.scale(scale_factor);
        let mut center = u0 + u1;
        center = center * 0.5;
        center = Pt::new(center.x - delta.y, center.y + delta.x);
        u0 = u0 - center;
        u1 = u1 - center;
        let theta1 = u0.y.atan2(u0.x);
        let theta2 = u1.y.atan2(u1.x);
        let mut theta_arc = theta2 - theta1;
        let pi = core::f32::consts::PI;
        if theta_arc < 0.0 && sweep_cw {
            theta_arc += pi * 2.0;
        } else if theta_arc > 0.0 && !sweep_cw {
            theta_arc -= pi * 2.0;
        }
        if theta_arc.abs() < pi / (1000.0 * 1000.0) {
            return self.line_to(end);
        }
        // setRotate(angle).preScale(rx, ry)
        let mut back = Matrix::rotate(angle);
        back.pre_scale(rx, ry);
        let segments = (theta_arc / (2.0 * pi / 3.0)).abs().ceil() as i32;
        let theta_width = theta_arc / segments as f32;
        let t = (0.5 * theta_width).tan();
        if !t.is_finite() {
            return;
        }
        let mut start_theta = theta1;
        let w = (0.5 + theta_width.cos() * 0.5).sqrt();
        let is_int = |v: f32| v == v.floor();
        let expect_integers =
            (pi / 2.0 - theta_width.abs()).abs() <= NEARLY_ZERO && is_int(rx) && is_int(ry) && is_int(end.x) && is_int(end.y);
        for _ in 0..segments {
            let end_theta = start_theta + theta_width;
            let sin_end = sin_snap(end_theta);
            let cos_end = cos_snap(end_theta);
            let p1 = Pt::new(cos_end, sin_end) + center;
            let p0 = Pt::new(p1.x + t * sin_end, p1.y + -t * cos_end);
            let mut m0 = back.map(p0);
            let mut m1 = back.map(p1);
            if expect_integers {
                m0 = Pt::new(round_f32(m0.x), round_f32(m0.y));
                m1 = Pt::new(round_f32(m1.x), round_f32(m1.y));
            }
            self.conic_to(m0, m1, w);
            start_theta = end_theta;
        }
        *self.pts.last_mut().unwrap() = end;
    }

    /// `transform(matrix)` (affine).
    pub fn transform(&mut self, m: &Matrix) {
        if m.is_identity() {
            return;
        }
        // `TransformConvexity`: a known convexity survives only a scale/translate of
        // axis-aligned points (otherwise the rasterizer computes it again).
        if self.known_convex {
            let axis_aligned = self.pts.windows(2).all(|w| w[0].x == w[1].x || w[0].y == w[1].y);
            let det = m.sx * m.sy - m.kx * m.ky;
            self.known_convex = m.kx == 0.0 && m.ky == 0.0 && axis_aligned && det != 0.0;
        }
        for p in &mut self.pts {
            *p = m.map(*p);
        }
    }

    /// The bounds of the points (`SkRect::setBounds`), None for an empty or non-finite path.
    pub fn bounds(&self) -> Option<(f32, f32, f32, f32)> {
        let first = *self.pts.first()?;
        let (mut l, mut t, mut r, mut b) = (first.x, first.y, first.x, first.y);
        let mut acc = 0.0f32;
        for p in &self.pts {
            acc *= p.x * p.y;
            l = l.min(p.x);
            t = t.min(p.y);
            r = r.max(p.x);
            b = b.max(p.y);
        }
        acc.is_finite().then_some((l, t, r, b))
    }

    /// `privateReversePathTo(path)`: appends `path`'s last contour reversed (no move).
    pub fn reverse_path_to(&mut self, src: &SkPath) {
        let mut pi = src.pts.len();
        let mut wi = src.weights.len();
        for &v in src.verbs.iter().rev() {
            let n = v.points();
            pi -= n;
            // pts[pi - 1 ..] are this verb's start and points.
            match v {
                Verb::Move => return,
                Verb::Line => self.line_to(src.pts[pi - 1]),
                Verb::Quad => self.quad_to(src.pts[pi], src.pts[pi - 1]),
                Verb::Conic => {
                    wi -= 1;
                    self.conic_to(src.pts[pi], src.pts[pi - 1], src.weights[wi]);
                }
                Verb::Cubic => self.cubic_to(src.pts[pi + 1], src.pts[pi], src.pts[pi - 1]),
                Verb::Close => {}
            }
        }
    }

    /// `addPath(src)` (append mode).
    pub fn add_path(&mut self, src: &SkPath) {
        for s in src.segments() {
            match s {
                Seg::Move(p) => self.move_to(p),
                Seg::Line(_, p) => self.line_to(p),
                Seg::Quad(q) => self.quad_to(q[1], q[2]),
                Seg::Conic(q, w) => self.conic_to(q[1], q[2], w),
                Seg::Cubic(c) => self.cubic_to(c[1], c[2], c[3]),
                Seg::Close => self.close(),
            }
        }
    }

    /// `SkPathPriv::ComputeConvexity` (true for convex, including degenerate).
    pub fn compute_convex(&self) -> bool {
        let mut nverbs = self.verbs.len();
        let mut npts = self.pts.len();
        while nverbs > 0 && self.verbs[nverbs - 1] == Verb::Move {
            nverbs -= 1;
            npts -= 1;
        }
        if nverbs == 0 {
            return true;
        }
        let pts = &self.pts[..npts];
        if concave_by_sign(pts) {
            return false;
        }
        let mut contour_count = 0;
        let mut needs_close = false;
        let mut state = Convexicator::default();
        let mut pi = 0usize;
        for &verb in &self.verbs[..nverbs] {
            let n = verb.points();
            if contour_count == 0 {
                if verb == Verb::Move {
                    state.set_move_pt(pts[pi]);
                } else {
                    contour_count += 1;
                    needs_close = true;
                }
            }
            if contour_count == 1 {
                if verb == Verb::Close || verb == Verb::Move {
                    if !state.close() {
                        return false;
                    }
                    needs_close = false;
                    contour_count += 1;
                } else {
                    for i in 0..n {
                        if !state.add_pt(pts[pi + i]) {
                            return false;
                        }
                    }
                }
            } else if verb != Verb::Move {
                return false;
            }
            pi += n;
        }
        if needs_close && !state.close() {
            return false;
        }
        if state.first_dir.is_none() && state.reversals >= 3 {
            return false;
        }
        true
    }

    /// `SkPath::isRect`: Some((rect, closed, dir)).
    pub fn is_rect(&self) -> Option<((f32, f32, f32, f32), bool, Dir)> {
        is_rect_contour(&self.pts, &self.verbs, &self.weights)
    }
}

pub(crate) fn midpoint(a: f32, b: f32) -> f32 {
    (0.5 * (a as f64 + b as f64)) as f32
}

fn round_f32(v: f32) -> f32 {
    // SkScalarRoundToScalar: floor(x + 0.5)
    (v + 0.5).floor()
}

fn concave_by_sign(points: &[Pt]) -> bool {
    if points.len() <= 3 {
        return false;
    }
    let sign = |x: f32| (x < 0.0) as i32;
    let mut curr = points[0];
    let first = curr;
    let mut dxes = 0;
    let mut dyes = 0;
    let mut last_sx = 2;
    let mut last_sy = 2;
    let mut idx = 1usize;
    for outer in 0..2 {
        loop {
            let p = if outer == 0 {
                if idx >= points.len() {
                    break;
                }
                points[idx]
            } else {
                first
            };
            let vec = p - curr;
            if !vec.is_zero() {
                if !vec.is_finite() {
                    return true;
                }
                let sx = sign(vec.x);
                let sy = sign(vec.y);
                dxes += (sx != last_sx) as i32;
                dyes += (sy != last_sy) as i32;
                if dxes > 3 || dyes > 3 {
                    return true;
                }
                last_sx = sx;
                last_sy = sy;
            }
            curr = p;
            idx += 1;
            if outer == 1 {
                break;
            }
        }
    }
    false
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum DirChange {
    Unknown,
    Left,
    Right,
    Straight,
    Backwards,
    Invalid,
}

#[derive(Clone, Copy)]
struct Convexicator {
    first_pt: Pt,
    first_vec: Pt,
    last_pt: Pt,
    last_vec: Pt,
    expected: DirChange,
    first_dir: Option<bool>,
    reversals: i32,
}

impl Default for Convexicator {
    fn default() -> Self {
        Self { first_pt: Pt::default(), first_vec: Pt::default(), last_pt: Pt::default(), last_vec: Pt::default(), expected: DirChange::Invalid, first_dir: None, reversals: 0 }
    }
}

impl Convexicator {
    fn set_move_pt(&mut self, p: Pt) {
        self.first_pt = p;
        self.last_pt = p;
        self.expected = DirChange::Invalid;
    }
    fn add_pt(&mut self, p: Pt) -> bool {
        if self.last_pt == p {
            return true;
        }
        if self.first_pt == self.last_pt && self.expected == DirChange::Invalid && self.last_vec.is_zero() {
            self.last_vec = p - self.last_pt;
            self.first_vec = self.last_vec;
        } else if !self.add_vec(p - self.last_pt) {
            return false;
        }
        self.last_pt = p;
        true
    }
    fn close(&mut self) -> bool {
        let first = self.first_pt;
        let fv = self.first_vec;
        self.add_pt(first) && self.add_vec(fv)
    }
    fn direction_change(&self, cur: Pt) -> DirChange {
        let cross = self.last_vec.cross(cur);
        if !cross.is_finite() {
            return DirChange::Unknown;
        }
        if cross == 0.0 {
            return if self.last_vec.dot(cur) < 0.0 { DirChange::Backwards } else { DirChange::Straight };
        }
        if cross > 0.0 { DirChange::Right } else { DirChange::Left }
    }
    fn add_vec(&mut self, cur: Pt) -> bool {
        match self.direction_change(cur) {
            d @ (DirChange::Left | DirChange::Right) => {
                if self.expected == DirChange::Invalid {
                    self.expected = d;
                    self.first_dir = Some(d == DirChange::Right);
                } else if d != self.expected {
                    self.first_dir = None;
                    return false;
                }
                self.last_vec = cur;
                true
            }
            DirChange::Straight => true,
            DirChange::Backwards => {
                self.last_vec = cur;
                self.reversals += 1;
                self.reversals < 3
            }
            DirChange::Unknown | DirChange::Invalid => false,
        }
    }
}

/// `SkPathPriv::IsRectContour(pts, verbs, mask, allowPartial = false)`.
fn is_rect_contour(pts: &[Pt], verbs: &[Verb], _weights: &[f32]) -> Option<((f32, f32, f32, f32), bool, Dir)> {
    if verbs.iter().any(|v| matches!(v, Verb::Quad | Verb::Conic | Verb::Cubic)) || !verbs.contains(&Verb::Line) {
        return None;
    }
    if pts.len() < 4 || verbs.len() < 4 {
        return None;
    }
    let sorted = |a: Pt, b: Pt| (a.x.min(b.x), a.y.min(b.y), a.x.max(b.x), a.y.max(b.y));
    // trivial_rect
    if pts.len() == 4 && verbs == [Verb::Move, Verb::Line, Verb::Line, Verb::Line, Verb::Close] {
        let v0 = pts[1] - pts[0];
        let v1 = pts[2] - pts[1];
        let v2 = pts[3] - pts[2];
        let ao = |a: Pt, b: Pt| ((a.x == 0.0) ^ (b.x == 0.0)) & ((a.y == 0.0) ^ (b.y == 0.0));
        if ((v0.x == 0.0) ^ (v0.y == 0.0)) & ao(v0, v1) & ao(v1, v2) & ao(v2, pts[0] - pts[3]) {
            let dir = if v0.cross(v1) > 0.0 { Dir::Cw } else { Dir::Ccw };
            return Some((sorted(pts[0], pts[2]), true, dir));
        }
        return None;
    }
    let make_dir = |dx: f32, dy: f32| -> i32 { ((dx != 0.0) as i32) | (((dx > 0.0 || dy > 0.0) as i32) << 1) };
    let mut corners = 0usize;
    let mut line_start = Pt::new(0.0, 0.0);
    let mut first_pt: Option<usize> = None;
    let mut last_pt: Option<usize> = None;
    let mut first_corner = Pt::default();
    let mut third_corner = Pt::default();
    let mut directions = [-1i32; 5];
    let mut closed_or_moved = false;
    let mut auto_close = false;
    let mut pi = 0usize;
    for &verb in verbs {
        match verb {
            Verb::Close | Verb::Line => {
                if verb == Verb::Close {
                    auto_close = true;
                }
                if verb != Verb::Close {
                    last_pt = Some(pi);
                }
                let line_end = if verb == Verb::Close {
                    pts[first_pt?]
                } else {
                    let p = pts[pi];
                    pi += 1;
                    p
                };
                let d = line_end - line_start;
                if d.x != 0.0 && d.y != 0.0 {
                    return None;
                }
                if !d.is_finite() {
                    return None;
                }
                if line_start == line_end {
                    continue;
                }
                let next = make_dir(d.x, d.y);
                if corners == 0 {
                    directions[0] = next;
                    corners = 1;
                    closed_or_moved = false;
                    line_start = line_end;
                    continue;
                }
                if closed_or_moved {
                    return None;
                }
                if auto_close && next == directions[0] {
                    continue;
                }
                closed_or_moved = auto_close;
                if directions[corners - 1] == next {
                    if corners == 3 && verb == Verb::Line {
                        third_corner = line_end;
                    }
                    line_start = line_end;
                    continue;
                }
                directions[corners] = next;
                corners += 1;
                match corners {
                    2 => first_corner = line_start,
                    3 => {
                        if (directions[0] ^ directions[2]) != 2 {
                            return None;
                        }
                        third_corner = line_end;
                    }
                    4 => {
                        if (directions[1] ^ directions[3]) != 2 {
                            return None;
                        }
                    }
                    _ => return None,
                }
                line_start = line_end;
            }
            Verb::Move => {
                if corners == 0 {
                    first_pt = Some(pi);
                } else {
                    let c = pts[first_pt?] - pts[last_pt?];
                    if c.x != 0.0 && c.y != 0.0 {
                        return None;
                    }
                }
                line_start = pts[pi];
                pi += 1;
                closed_or_moved = true;
            }
            _ => return None,
        }
    }
    if !(3..=4).contains(&corners) {
        return None;
    }
    let c = pts[first_pt?] - pts[last_pt?];
    if c.x != 0.0 && c.y != 0.0 {
        return None;
    }
    let dir = if directions[0] == ((directions[1] + 1) & 3) { Dir::Cw } else { Dir::Ccw };
    Some((sorted(first_corner, third_corner), auto_close, dir))
}
