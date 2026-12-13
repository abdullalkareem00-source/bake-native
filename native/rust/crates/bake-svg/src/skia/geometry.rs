//! `SkGeometry`: the quad / cubic / conic math the stroker and the edge builder use, with
//! Skia's float operations in Skia's order.

use super::{Matrix, Pt, NEARLY_ZERO, ROOT2_OVER2, Dir};

fn valid_unit_divide(mut numer: f32, mut denom: f32) -> Option<f32> {
    if numer < 0.0 {
        numer = -numer;
        denom = -denom;
    }
    if denom == 0.0 || numer == 0.0 || numer >= denom {
        return None;
    }
    let r = numer / denom;
    if r.is_nan() || r == 0.0 {
        return None;
    }
    Some(r)
}

fn is_not_monotonic(a: f32, b: f32, c: f32) -> bool {
    let ab = a - b;
    let mut bc = b - c;
    if ab < 0.0 {
        bc = -bc;
    }
    ab == 0.0 || bc < 0.0
}

/// `SkFindUnitQuadRoots`.
pub(crate) fn find_unit_quad_roots(a: f32, b: f32, c: f32) -> Vec<f32> {
    let (roots, n) = unit_quad_roots(a, b, c);
    roots[..n].to_vec()
}

/// `SkFindUnitQuadRoots` without the heap: the roots, ascending, and how many there are.
pub(crate) fn unit_quad_roots(a: f32, b: f32, c: f32) -> ([f32; 2], usize) {
    let mut roots = [0.0f32; 2];
    if a == 0.0 {
        return match valid_unit_divide(-c, b) {
            Some(t) => ([t, 0.0], 1),
            None => (roots, 0),
        };
    }
    let dr = b as f64 * b as f64 - 4.0 * a as f64 * c as f64;
    if dr < 0.0 {
        return (roots, 0);
    }
    let r = dr.sqrt() as f32;
    if !r.is_finite() {
        return (roots, 0);
    }
    let q = if b < 0.0 { -(b - r) / 2.0 } else { -(b + r) / 2.0 };
    let mut n = 0;
    if let Some(t) = valid_unit_divide(q, a) {
        roots[n] = t;
        n += 1;
    }
    if let Some(t) = valid_unit_divide(c, q) {
        roots[n] = t;
        n += 1;
    }
    if n == 2 {
        if roots[0] > roots[1] {
            roots.swap(0, 1);
        } else if roots[0] == roots[1] {
            n = 1;
        }
    }
    (roots, n)
}

/// `SkEvalQuadAt` (`SkQuadCoeff`).
pub(crate) fn eval_quad(src: &[Pt; 3], t: f32) -> Pt {
    let c = src[0];
    let p1 = src[1];
    let p2 = src[2];
    let d = p1 - c;
    let b = d + d;
    let a = p2 - (p1 + p1) + c;
    Pt::new((a.x * t + b.x) * t + c.x, (a.y * t + b.y) * t + c.y)
}

/// `SkEvalQuadTangentAt`.
pub(crate) fn eval_quad_tangent(src: &[Pt; 3], t: f32) -> Pt {
    if (t == 0.0 && src[0] == src[1]) || (t == 1.0 && src[1] == src[2]) {
        return src[2] - src[0];
    }
    let b = src[1] - src[0];
    let a = src[2] - src[1] - b;
    let tt = Pt::new(a.x * t + b.x, a.y * t + b.y);
    tt + tt
}

fn interp(a: Pt, b: Pt, t: f32) -> Pt {
    Pt::new(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
}

/// `SkChopQuadAt`.
pub(crate) fn chop_quad_at(src: &[Pt; 3], t: f32) -> [Pt; 5] {
    let p01 = interp(src[0], src[1], t);
    let p12 = interp(src[1], src[2], t);
    [src[0], p01, interp(p01, p12, t), p12, src[2]]
}

/// The one or two quads a chop at an extremum gives: the first `.1` of `.0`.
pub(crate) type ChoppedQuad = ([[Pt; 3]; 2], usize);

/// `SkChopQuadAtYExtrema`: one or two quads monotonic in y.
pub(crate) fn chop_quad_at_y_extrema(src: &[Pt; 3]) -> ChoppedQuad {
    let a = src[0].y;
    let mut b = src[1].y;
    let c = src[2].y;
    if is_not_monotonic(a, b, c) {
        if let Some(t) = valid_unit_divide(a - b, a - b - b + c) {
            let mut d = chop_quad_at(src, t);
            // flatten_double_quad_extrema
            d[1].y = d[2].y;
            d[3].y = d[2].y;
            return ([[d[0], d[1], d[2]], [d[2], d[3], d[4]]], 2);
        }
        b = if (a - b).abs() < (b - c).abs() { a } else { c };
    }
    let one = [Pt::new(src[0].x, a), Pt::new(src[1].x, b), Pt::new(src[2].x, c)];
    ([one, one], 1)
}

/// `SkChopQuadAtXExtrema`: one or two quads monotonic in x.
pub(crate) fn chop_quad_at_x_extrema(src: &[Pt; 3]) -> ChoppedQuad {
    let a = src[0].x;
    let mut b = src[1].x;
    let c = src[2].x;
    if is_not_monotonic(a, b, c) {
        if let Some(t) = valid_unit_divide(a - b, a - b - b + c) {
            let mut d = chop_quad_at(src, t);
            d[1].x = d[2].x;
            d[3].x = d[2].x;
            return ([[d[0], d[1], d[2]], [d[2], d[3], d[4]]], 2);
        }
        b = if (a - b).abs() < (b - c).abs() { a } else { c };
    }
    let one = [Pt::new(a, src[0].y), Pt::new(b, src[1].y), Pt::new(c, src[2].y)];
    ([one, one], 1)
}

/// `SkChopCubicAtXExtrema`: cubics monotonic in x.
pub(crate) fn chop_cubic_at_x_extrema(src: &[Pt; 4]) -> Vec<[Pt; 4]> {
    let ts = find_cubic_extrema(src[0].x, src[1].x, src[2].x, src[3].x);
    let mut out = chop_cubic_at_ts(src, &ts);
    if !ts.is_empty() {
        let n = out.len();
        for k in 0..(n - 1).min(2) {
            let x = out[k][3].x;
            out[k][2].x = x;
            out[k + 1][1].x = x;
        }
    }
    out
}

/// `SkFindQuadMaxCurvature`.
pub(crate) fn find_quad_max_curvature(src: &[Pt; 3]) -> f32 {
    let ax = src[1].x - src[0].x;
    let ay = src[1].y - src[0].y;
    let bx = src[0].x - src[1].x - src[1].x + src[2].x;
    let by = src[0].y - src[1].y - src[1].y + src[2].y;
    let mut numer = -(ax * bx + ay * by);
    let mut denom = bx * bx + by * by;
    if denom < 0.0 {
        numer = -numer;
        denom = -denom;
    }
    if numer <= 0.0 {
        return 0.0;
    }
    if numer >= denom {
        return 1.0;
    }
    numer / denom
}

fn cubic_coeff(src: &[Pt; 4]) -> (Pt, Pt, Pt, Pt) {
    let (p0, p1, p2, p3) = (src[0], src[1], src[2], src[3]);
    let a = p3 + (p1 - p2) * 3.0 - p0;
    let b = (p2 - (p1 + p1) + p0) * 3.0;
    let c = (p1 - p0) * 3.0;
    (a, b, c, p0)
}

/// `SkEvalCubicAt` (location).
pub(crate) fn eval_cubic(src: &[Pt; 4], t: f32) -> Pt {
    let (a, b, c, d) = cubic_coeff(src);
    Pt::new(((a.x * t + b.x) * t + c.x) * t + d.x, ((a.y * t + b.y) * t + c.y) * t + d.y)
}

fn eval_cubic_derivative(src: &[Pt; 4], t: f32) -> Pt {
    let (p0, p1, p2, p3) = (src[0], src[1], src[2], src[3]);
    let a = p3 + (p1 - p2) * 3.0 - p0;
    let bb = p2 - (p1 + p1) + p0;
    let b = bb + bb;
    let c = p1 - p0;
    Pt::new((a.x * t + b.x) * t + c.x, (a.y * t + b.y) * t + c.y)
}

/// `SkEvalCubicAt` (tangent).
pub(crate) fn eval_cubic_tangent(src: &[Pt; 4], t: f32) -> Pt {
    if (t == 0.0 && src[0] == src[1]) || (t == 1.0 && src[2] == src[3]) {
        let mut tan = if t == 0.0 { src[2] - src[0] } else { src[3] - src[1] };
        if tan.x == 0.0 && tan.y == 0.0 {
            tan = src[3] - src[0];
        }
        return tan;
    }
    eval_cubic_derivative(src, t)
}

fn mix(a: Pt, b: Pt, t: f32) -> Pt {
    Pt::new((b.x - a.x) * t + a.x, (b.y - a.y) * t + a.y)
}

/// `SkChopCubicAt(src, dst[7], t)`.
pub(crate) fn chop_cubic_at(src: &[Pt; 4], t: f32) -> [Pt; 7] {
    if t == 1.0 {
        return [src[0], src[1], src[2], src[3], src[3], src[3], src[3]];
    }
    let ab = mix(src[0], src[1], t);
    let bc = mix(src[1], src[2], t);
    let cd = mix(src[2], src[3], t);
    let abc = mix(ab, bc, t);
    let bcd = mix(bc, cd, t);
    let abcd = mix(abc, bcd, t);
    [src[0], ab, abc, abcd, bcd, cd, src[3]]
}

/// `SkChopCubicAt(src, dst[10], t0, t1)`.
fn chop_cubic_at2(src: &[Pt; 4], t0: f32, t1: f32) -> [Pt; 10] {
    if t1 == 1.0 {
        let d = chop_cubic_at(src, t0);
        return [d[0], d[1], d[2], d[3], d[4], d[5], d[6], src[3], src[3], src[3]];
    }
    let lo = |t: f32| {
        let ab = mix(src[0], src[1], t);
        let bc = mix(src[1], src[2], t);
        let cd = mix(src[2], src[3], t);
        let abc = mix(ab, bc, t);
        let bcd = mix(bc, cd, t);
        (ab, bc, cd, abc, bcd, mix(abc, bcd, t))
    };
    let (ab0, _bc0, _cd0, abc0, bcd0, abcd0) = lo(t0);
    let (_ab1, _bc1, cd1, abc1, bcd1, abcd1) = lo(t1);
    // middle = mix(abc, bcd, (t1, t0)): lanes (lo: t0 values with t1, hi: t1 values with t0)
    let m_lo = mix(abc0, bcd0, t1);
    let m_hi = mix(abc1, bcd1, t0);
    [src[0], ab0, abc0, abcd0, m_lo, m_hi, abcd1, bcd1, cd1, src[3]]
}

/// `SkChopCubicAt(src, dst, tValues, count)`: count + 1 cubics.
pub(crate) fn chop_cubic_at_ts(src: &[Pt; 4], ts: &[f32]) -> Vec<[Pt; 4]> {
    if ts.is_empty() {
        return vec![*src];
    }
    let mut out_pts: Vec<Pt> = Vec::with_capacity(3 * ts.len() + 1);
    let mut cur = *src;
    let mut i = 0;
    let pin = |v: f32| v.clamp(0.0, 1.0);
    while i + 1 < ts.len() {
        let (mut a, mut b) = (ts[i], ts[i + 1]);
        if i != 0 {
            let last = ts[i - 1];
            a = pin((a - last) / (1.0 - last));
            b = pin((b - last) / (1.0 - last));
        }
        let d = chop_cubic_at2(&cur, a, b);
        out_pts.extend_from_slice(&d[..6]);
        cur = [d[6], d[7], d[8], d[9]];
        i += 2;
    }
    if i < ts.len() {
        let mut t = ts[i];
        if i != 0 {
            let last = ts[i - 1];
            t = pin((t - last) / (1.0 - last));
        }
        let d = chop_cubic_at(&cur, t);
        out_pts.extend_from_slice(&d[..3]);
        cur = [d[3], d[4], d[5], d[6]];
    }
    out_pts.extend_from_slice(&cur);
    out_pts.windows(4).step_by(3).map(|w| [w[0], w[1], w[2], w[3]]).collect()
}

/// `SkFindCubicExtrema`.
fn find_cubic_extrema(a: f32, b: f32, c: f32, d: f32) -> Vec<f32> {
    let aa = d - a + 3.0 * (b - c);
    let bb = 2.0 * (a - b - b + c);
    let cc = b - a;
    find_unit_quad_roots(aa, bb, cc)
}

/// `SkChopCubicAtYExtrema`: cubics monotonic in y.
pub(crate) fn chop_cubic_at_y_extrema(src: &[Pt; 4]) -> Vec<[Pt; 4]> {
    let ts = find_cubic_extrema(src[0].y, src[1].y, src[2].y, src[3].y);
    let mut out = chop_cubic_at_ts(src, &ts);
    if !ts.is_empty() {
        // flatten_double_cubic_extrema on dst[0..] and dst[3..]: coords 4 and 8 take 6, i.e.
        // the y of the points around each joint take the joint's y.
        let n = out.len();
        for k in 0..n - 1 {
            if k >= 2 {
                break;
            }
            let y = out[k][3].y;
            out[k][2].y = y;
            out[k + 1][1].y = y;
        }
    }
    out
}

/// `SkFindCubicInflections`.
pub(crate) fn find_cubic_inflections(src: &[Pt; 4]) -> Vec<f32> {
    let ax = src[1].x - src[0].x;
    let ay = src[1].y - src[0].y;
    let bx = src[2].x - 2.0 * src[1].x + src[0].x;
    let by = src[2].y - 2.0 * src[1].y + src[0].y;
    let cx = src[3].x + 3.0 * (src[1].x - src[2].x) - src[0].x;
    let cy = src[3].y + 3.0 * (src[1].y - src[2].y) - src[0].y;
    find_unit_quad_roots(bx * cy - by * cx, ax * cy - ay * cx, ax * by - ay * bx)
}

fn solve_cubic_poly(coeff: [f32; 4]) -> Vec<f32> {
    if coeff[0].abs() <= NEARLY_ZERO {
        return find_unit_quad_roots(coeff[1], coeff[2], coeff[3]);
    }
    let inva = 1.0 / coeff[0];
    let a = coeff[1] * inva;
    let b = coeff[2] * inva;
    let c = coeff[3] * inva;
    let q = (a * a - b * 3.0) / 9.0;
    let r = (2.0 * a * a * a - 9.0 * a * b + 27.0 * c) / 54.0;
    let q3 = q * q * q;
    let r2_minus_q3 = r * r - q3;
    let adiv3 = a / 3.0;
    let pin = |v: f32| v.clamp(0.0, 1.0);
    if r2_minus_q3 < 0.0 {
        let theta = (r / q3.sqrt()).clamp(-1.0, 1.0).acos();
        let neg2_root_q = -2.0 * q.sqrt();
        let pi = core::f32::consts::PI;
        let mut t = [
            pin(neg2_root_q * (theta / 3.0).cos() - adiv3),
            pin(neg2_root_q * ((theta + 2.0 * pi) / 3.0).cos() - adiv3),
            pin(neg2_root_q * ((theta - 2.0 * pi) / 3.0).cos() - adiv3),
        ];
        // bubble_sort
        for i in (1..3).rev() {
            for j in (1..=i).rev() {
                if t[j] < t[j - 1] {
                    t.swap(j, j - 1);
                }
            }
        }
        let mut v = t.to_vec();
        v.dedup();
        v
    } else {
        let mut a2 = r.abs() + r2_minus_q3.sqrt();
        a2 = a2.powf(0.333_333_3);
        if r > 0.0 {
            a2 = -a2;
        }
        if a2 != 0.0 {
            a2 += q / a2;
        }
        vec![pin(a2 - adiv3)]
    }
}

fn formulate_f1_dot_f2(src: [f32; 4]) -> [f32; 4] {
    let a = src[1] - src[0];
    let b = src[2] - 2.0 * src[1] + src[0];
    let c = src[3] + 3.0 * (src[1] - src[2]) - src[0];
    [c * c, 3.0 * b * c, 2.0 * b * b + c * a, a * b]
}

/// `SkFindCubicMaxCurvature`.
pub(crate) fn find_cubic_max_curvature(src: &[Pt; 4]) -> Vec<f32> {
    let cx = formulate_f1_dot_f2([src[0].x, src[1].x, src[2].x, src[3].x]);
    let cy = formulate_f1_dot_f2([src[0].y, src[1].y, src[2].y, src[3].y]);
    solve_cubic_poly([cx[0] + cy[0], cx[1] + cy[1], cx[2] + cy[2], cx[3] + cy[3]])
}

/// `SkFindCubicCusp`: the t of a cusp, or -1.
pub(crate) fn find_cubic_cusp(src: &[Pt; 4]) -> f32 {
    if src[0] == src[1] || src[2] == src[3] {
        return -1.0;
    }
    let on_same_side = |test: usize, line: usize| {
        let origin = src[line];
        let l = src[line + 1] - origin;
        let c0 = l.cross(src[test] - origin);
        let c1 = l.cross(src[test + 1] - origin);
        c0 * c1 >= 0.0
    };
    if on_same_side(0, 2) || on_same_side(2, 0) {
        return -1.0;
    }
    for t in find_cubic_max_curvature(src) {
        if 0.0 >= t || t >= 1.0 {
            continue;
        }
        let d = eval_cubic_derivative(src, t);
        let mag = d.length_sqd();
        let precision = (src[1].distance_sqd(src[0]) + src[2].distance_sqd(src[1]) + src[3].distance_sqd(src[2])) * 1e-8;
        if mag < precision {
            return t;
        }
    }
    -1.0
}

#[derive(Clone, Copy, Debug)]
pub(crate) struct Conic {
    pub pts: [Pt; 3],
    pub w: f32,
}

impl Conic {
    pub fn new(pts: [Pt; 3], w: f32) -> Self {
        Self { pts, w }
    }

    /// `SkConic::evalAt` (`SkConicCoeff`).
    pub fn eval(&self, t: f32) -> Pt {
        let (p0, p1, p2) = (self.pts[0], self.pts[1], self.pts[2]);
        let p1w = p1 * self.w;
        let nc = p0;
        let na = p2 - (p1w + p1w) + p0;
        let d = p1w - p0;
        let nb = d + d;
        let dc = 1.0f32;
        let dd = self.w - dc;
        let db = dd + dd;
        let da = 0.0 - db;
        let numer = Pt::new((na.x * t + nb.x) * t + nc.x, (na.y * t + nb.y) * t + nc.y);
        let denom = (da * t + db) * t + dc;
        Pt::new(numer.x / denom, numer.y / denom)
    }

    /// `SkConic::evalTangentAt`.
    pub fn eval_tangent(&self, t: f32) -> Pt {
        if (t == 0.0 && self.pts[0] == self.pts[1]) || (t == 1.0 && self.pts[1] == self.pts[2]) {
            return self.pts[2] - self.pts[0];
        }
        let (p0, p1, p2) = (self.pts[0], self.pts[1], self.pts[2]);
        let p20 = p2 - p0;
        let p10 = p1 - p0;
        let c = p10 * self.w;
        let a = p20 * self.w - p20;
        let b = p20 - c - c;
        Pt::new((a.x * t + b.x) * t + c.x, (a.y * t + b.y) * t + c.y)
    }

    /// `SkConic::chop` (`SK_SUPPORT_LEGACY_CONIC_CHOP`, as Chromium builds Skia).
    pub fn chop(&self) -> [Conic; 2] {
        let scale = 1.0 / (1.0 + self.w);
        let new_w = (0.5 + self.w * 0.5).sqrt();
        let (p0, p1, p2) = (self.pts[0], self.pts[1], self.pts[2]);
        let wp1 = p1 * self.w;
        let sum = p0 + (wp1 + wp1) + p2;
        let mut m = Pt::new(sum.x * scale * 0.5, sum.y * scale * 0.5);
        if !m.is_finite() {
            let w_d = self.w as f64;
            let w_2 = w_d * 2.0;
            let scale_half = 1.0 / (1.0 + w_d) * 0.5;
            m = Pt::new(
                ((p0.x as f64 + w_2 * p1.x as f64 + p2.x as f64) * scale_half) as f32,
                ((p0.y as f64 + w_2 * p1.y as f64 + p2.y as f64) * scale_half) as f32,
            );
        }
        let a1 = p0 + wp1;
        let b1 = wp1 + p2;
        [
            Conic::new([p0, Pt::new(a1.x * scale, a1.y * scale), m], new_w),
            Conic::new([m, Pt::new(b1.x * scale, b1.y * scale), p2], new_w),
        ]
    }

    /// `computeQuadPOW2(tol)`.
    pub fn quad_pow2(&self, tol: f32) -> u32 {
        let finite = self.pts.iter().all(|p| p.is_finite());
        if tol < 0.0 || !tol.is_finite() || !finite || self.w < 0.0 || !self.w.is_finite() {
            return 0;
        }
        let a = self.w - 1.0;
        let k = a / (4.0 * (2.0 + a));
        let x = k * (self.pts[0].x - 2.0 * self.pts[1].x + self.pts[2].x);
        let y = k * (self.pts[0].y - 2.0 * self.pts[1].y + self.pts[2].y);
        let mut error = (x * x + y * y).sqrt();
        let mut pow2 = 0;
        while pow2 < 5 {
            if error <= tol {
                break;
            }
            error *= 0.25;
            pow2 += 1;
        }
        pow2
    }

    /// `chopIntoQuadsPOW2`: 2^pow2 quads as 2 * 2^pow2 + 1 points, which replace what `pts`
    /// held (a caller with many conics keeps one list for all of them).
    pub fn chop_into_quads_pow2(&self, mut pow2: u32, pts: &mut Vec<Pt>) {
        pts.clear();
        if self.w < 0.0 || !self.w.is_finite() {
            pow2 = 0;
        }
        if pow2 == 5 {
            let d = self.chop();
            if d[0].pts[1].equals_within(d[0].pts[2], NEARLY_ZERO) && d[1].pts[0].equals_within(d[1].pts[1], NEARLY_ZERO) {
                let p = d[0].pts[1];
                pts.extend_from_slice(&[self.pts[0], p, p, p, d[1].pts[2]]);
                return finite_or_ctrl(self, pts);
            }
        }
        pts.push(self.pts[0]);
        subdivide(self, pts, pow2);
        finite_or_ctrl(self, pts)
    }
}

fn finite_or_ctrl(c: &Conic, pts: &mut [Pt]) {
    if !pts.iter().all(|p| p.is_finite()) {
        let n = pts.len();
        for p in &mut pts[1..n - 1] {
            *p = c.pts[1];
        }
    }
}

fn between(a: f32, b: f32, c: f32) -> bool {
    (a - b) * (c - b) <= 0.0
}

fn subdivide(src: &Conic, pts: &mut Vec<Pt>, level: u32) {
    if level == 0 {
        pts.push(src.pts[1]);
        pts.push(src.pts[2]);
        return;
    }
    let mut dst = src.chop();
    let start_y = src.pts[0].y;
    let end_y = src.pts[2].y;
    if between(start_y, src.pts[1].y, end_y) {
        let mid_y = dst[0].pts[2].y;
        if !between(start_y, mid_y, end_y) {
            let closer = if (mid_y - start_y).abs() < (mid_y - end_y).abs() { start_y } else { end_y };
            dst[0].pts[2].y = closer;
            dst[1].pts[0].y = closer;
        }
        if !between(start_y, dst[0].pts[1].y, dst[0].pts[2].y) {
            dst[0].pts[1].y = start_y;
        }
        if !between(dst[1].pts[0].y, dst[1].pts[1].y, end_y) {
            dst[1].pts[1].y = end_y;
        }
    }
    subdivide(&dst[0], pts, level - 1);
    subdivide(&dst[1], pts, level - 1);
}

/// `SkAutoConicToQuads::computeQuads(pts, weight, tol)`: the quads' points, which replace
/// what `out` held.
pub(crate) fn conic_to_quads(pts: [Pt; 3], w: f32, tol: f32, out: &mut Vec<Pt>) {
    if w <= 0.0 {
        out.clear();
        out.extend_from_slice(&[pts[0], Pt::new((pts[0].x + pts[2].x) * 0.5, (pts[0].y + pts[2].y) * 0.5), pts[2]]);
        return;
    }
    let c = Conic::new(pts, w);
    let pow2 = c.quad_pow2(tol);
    c.chop_into_quads_pow2(pow2, out)
}

/// The conics of an arc of the unit circle, at most one a quadrant and one more: the first
/// `.1` of `.0`.
pub(crate) type UnitArc = ([Conic; 5], usize);

/// `SkConic::BuildUnitArc`, mapped by `user`.
pub(crate) fn build_unit_arc(u_start: Pt, u_stop: Pt, dir: Dir, user: &Matrix) -> UnitArc {
    let none = Conic::new([Pt::default(); 3], 0.0);
    let mut dst = ([none; 5], 0usize);
    let x = u_start.dot(u_stop);
    let mut y = u_start.cross(u_stop);
    let abs_y = y.abs();
    if abs_y <= NEARLY_ZERO && x > 0.0 && ((y >= 0.0 && dir == Dir::Cw) || (y <= 0.0 && dir == Dir::Ccw)) {
        return dst;
    }
    if dir == Dir::Ccw {
        y = -y;
    }
    let mut quadrant = 0usize;
    if y == 0.0 {
        quadrant = 2;
    } else if x == 0.0 {
        quadrant = if y > 0.0 { 1 } else { 3 };
    } else {
        if y < 0.0 {
            quadrant += 2;
        }
        if (x < 0.0) != (y < 0.0) {
            quadrant += 1;
        }
    }
    const Q: [Pt; 8] = [
        Pt::new(1.0, 0.0),
        Pt::new(1.0, 1.0),
        Pt::new(0.0, 1.0),
        Pt::new(-1.0, 1.0),
        Pt::new(-1.0, 0.0),
        Pt::new(-1.0, -1.0),
        Pt::new(0.0, -1.0),
        Pt::new(1.0, -1.0),
    ];
    for i in 0..quadrant {
        dst.0[i] = Conic::new([Q[i * 2], Q[i * 2 + 1], Q[(i * 2 + 2) % 8]], ROOT2_OVER2);
    }
    dst.1 = quadrant;
    let final_p = Pt::new(x, y);
    let last_q = Q[(quadrant * 2) % 8];
    let dot = last_q.dot(final_p);
    if dot.is_nan() {
        return ([none; 5], 0);
    }
    if dot < 1.0 {
        let mut off = Pt::new(last_q.x + x, last_q.y + y);
        let cos_theta_over2 = ((1.0 + dot) / 2.0).sqrt();
        off.set_length(1.0 / cos_theta_over2);
        if !last_q.equals_within_default(off) {
            dst.0[dst.1] = Conic::new([last_q, off, final_p], cos_theta_over2);
            dst.1 += 1;
        }
    }
    let mut m = Matrix::sin_cos(u_start.y, u_start.x);
    if dir == Dir::Ccw {
        m.pre_scale(1.0, -1.0);
    }
    let m = Matrix::concat(user, &m);
    for c in &mut dst.0[..dst.1] {
        for p in &mut c.pts {
            *p = m.map(*p);
        }
    }
    dst
}
