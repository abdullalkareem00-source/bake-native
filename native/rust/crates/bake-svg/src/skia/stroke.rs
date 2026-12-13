//! `SkStroke` / `SkPathStroker` / `SkStrokerPriv`: the outline Skia fills for a stroke, with
//! conics stroked as conics (the true arc offset into quadratics).

use super::geometry::{self, Conic};
use super::{Dir, Matrix, Pt, SkPath, Seg, Verb, NEARLY_ZERO, ROOT2_OVER2};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Cap {
    Butt,
    Round,
    Square,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Join {
    Miter,
    Round,
    Bevel,
}

#[derive(Clone, Copy, Debug)]
pub(crate) struct StrokeRec {
    pub width: f32,
    pub miter_limit: f32,
    pub cap: Cap,
    pub join: Join,
    pub res_scale: f32,
}

// ------------------------------------------------------------------ caps and joins

fn cap(cap: Cap, sink: &mut SkPath, pivot: Pt, normal: Pt, stop: Pt, extend_last_pt: bool) {
    match cap {
        Cap::Butt => sink.line_to(stop),
        Cap::Round => {
            let parallel = normal.rotate_cw();
            let projected = pivot + parallel;
            sink.conic_to(projected + normal, projected, ROOT2_OVER2);
            sink.conic_to(projected - normal, stop, ROOT2_OVER2);
        }
        Cap::Square => {
            let parallel = normal.rotate_cw();
            if extend_last_pt {
                sink.set_last_pt(pivot + normal + parallel);
                sink.line_to(pivot - normal + parallel);
            } else {
                sink.line_to(pivot + normal + parallel);
                sink.line_to(pivot - normal + parallel);
                sink.line_to(stop);
            }
        }
    }
}

fn is_clockwise(before: Pt, after: Pt) -> bool {
    before.x * after.y > before.y * after.x
}

#[derive(PartialEq, Eq)]
enum AngleType {
    Nearly180,
    Sharp,
    Shallow,
    NearlyLine,
}

fn dot_to_angle_type(dot: f32) -> AngleType {
    if dot >= 0.0 {
        if (1.0 - dot).abs() <= NEARLY_ZERO { AngleType::NearlyLine } else { AngleType::Shallow }
    } else if (1.0 + dot).abs() <= NEARLY_ZERO {
        AngleType::Nearly180
    } else {
        AngleType::Sharp
    }
}

fn handle_inner_join(inner: &mut SkPath, pivot: Pt, after: Pt) {
    inner.line_to(pivot);
    inner.line_to(Pt::new(pivot.x - after.x, pivot.y - after.y));
}

#[allow(clippy::too_many_arguments)]
fn join(
    join: Join,
    outer: &mut SkPath,
    inner: &mut SkPath,
    before_unit_normal: Pt,
    pivot: Pt,
    after_unit_normal: Pt,
    radius: f32,
    inv_miter_limit: f32,
    prev_is_line: bool,
    curr_is_line: bool,
) {
    match join {
        Join::Bevel => {
            let mut after = after_unit_normal.scale(radius);
            let (o, i) = if !is_clockwise(before_unit_normal, after_unit_normal) {
                after = -after;
                (inner, outer)
            } else {
                (outer, inner)
            };
            o.line_to(Pt::new(pivot.x + after.x, pivot.y + after.y));
            handle_inner_join(i, pivot, after);
        }
        Join::Round => {
            let dot = before_unit_normal.dot(after_unit_normal);
            if dot_to_angle_type(dot) == AngleType::NearlyLine {
                return;
            }
            let mut before = before_unit_normal;
            let mut after = after_unit_normal;
            let mut dir = Dir::Cw;
            let (o, i) = if !is_clockwise(before, after) {
                before = -before;
                after = -after;
                dir = Dir::Ccw;
                (inner, outer)
            } else {
                (outer, inner)
            };
            let m = Matrix::scale_translate(radius, radius, pivot.x, pivot.y);
            let (conics, count) = geometry::build_unit_arc(before, after, dir, &m);
            if count > 0 {
                for c in &conics[..count] {
                    o.conic_to(c.pts[1], c.pts[2], c.w);
                }
                let after = after.scale(radius);
                handle_inner_join(i, pivot, after);
            }
        }
        Join::Miter => {
            let dot = before_unit_normal.dot(after_unit_normal);
            let angle = dot_to_angle_type(dot);
            let mut before = before_unit_normal;
            let mut after = after_unit_normal;
            let mut curr_is_line = curr_is_line;
            if angle == AngleType::NearlyLine {
                return;
            }
            let (o, i): (&mut SkPath, &mut SkPath);
            let mut do_miter: Option<Pt> = None;
            if angle == AngleType::Nearly180 {
                curr_is_line = false;
                o = outer;
                i = inner;
            } else {
                let ccw = !is_clockwise(before, after);
                if ccw {
                    before = -before;
                    after = -after;
                    o = inner;
                    i = outer;
                } else {
                    o = outer;
                    i = inner;
                }
                if dot == 0.0 && inv_miter_limit <= 0.707_106_781 {
                    do_miter = Some((before + after) * radius);
                } else {
                    let sin_half = ((1.0 + dot) / 2.0).sqrt();
                    if sin_half < inv_miter_limit {
                        curr_is_line = false;
                    } else {
                        let mut mid = if angle == AngleType::Sharp {
                            let m = Pt::new(after.y - before.y, before.x - after.x);
                            if ccw { -m } else { m }
                        } else {
                            before + after
                        };
                        mid.set_length(radius / sin_half);
                        do_miter = Some(mid);
                    }
                }
            }
            if let Some(mid) = do_miter {
                if prev_is_line {
                    o.set_last_pt(pivot + mid);
                } else {
                    o.line_to(pivot + mid);
                }
            }
            let after = after.scale(radius);
            if !curr_is_line {
                o.line_to(Pt::new(pivot.x + after.x, pivot.y + after.y));
            }
            handle_inner_join(i, pivot, after);
        }
    }
}

// ------------------------------------------------------------------ the stroker

#[derive(Clone, Copy, Default)]
struct QuadConstruct {
    quad: [Pt; 3],
    tangent_start: Pt,
    tangent_end: Pt,
    start_t: f32,
    mid_t: f32,
    end_t: f32,
    start_set: bool,
    end_set: bool,
    opposite_tangents: bool,
}

impl QuadConstruct {
    fn init(&mut self, start: f32, end: f32) -> bool {
        self.start_t = start;
        self.mid_t = (start + end) * 0.5;
        self.end_t = end;
        self.start_set = false;
        self.end_set = false;
        self.start_t < self.mid_t && self.mid_t < self.end_t
    }
    fn init_with_start(&mut self, parent: &QuadConstruct) -> bool {
        if !self.init(parent.start_t, parent.mid_t) {
            return false;
        }
        self.quad[0] = parent.quad[0];
        self.tangent_start = parent.tangent_start;
        self.start_set = true;
        true
    }
    fn init_with_end(&mut self, parent: &QuadConstruct) -> bool {
        if !self.init(parent.mid_t, parent.end_t) {
            return false;
        }
        self.quad[2] = parent.quad[2];
        self.tangent_end = parent.tangent_end;
        self.end_set = true;
        true
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum ResultType {
    Split,
    Degenerate,
    Quad,
}

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Reduction {
    Point,
    Line,
    Quad,
    Degenerate,
    Degenerate2,
    Degenerate3,
}

const RECURSIVE_LIMITS: [i32; 4] = [5 * 3, 24, 16, 16];
const TANGENT_LIMIT: usize = 0;
const CONIC_LIMIT: usize = 2;
const QUAD_LIMIT: usize = 3;

#[derive(Clone, Copy, PartialEq, Eq)]
enum StrokeType {
    Outer,
    Inner,
}

struct Stroker {
    radius: f32,
    inv_miter_limit: f32,
    res_scale: f32,
    inv_res_scale: f32,
    inv_res_scale_squared: f32,
    first_normal: Pt,
    prev_normal: Pt,
    first_unit_normal: Pt,
    prev_unit_normal: Pt,
    first_pt: Pt,
    prev_pt: Pt,
    first_outer_pt: Pt,
    first_outer_pt_index: usize,
    segment_count: i32,
    prev_is_line: bool,
    cap: Cap,
    join: Join,
    inner: SkPath,
    outer: SkPath,
    cusper: SkPath,
    stroke_type: StrokeType,
    recursion_depth: i32,
    found_tangents: bool,
    join_completed: bool,
}

fn set_normal_unit_normal(before: Pt, after: Pt, scale: f32, radius: f32) -> Option<(Pt, Pt)> {
    let unit = Pt::with_length((after.x - before.x) * scale, (after.y - before.y) * scale, 1.0)?;
    let unit = unit.rotate_ccw();
    Some((unit.scale(radius), unit))
}

fn set_normal_unit_normal_vec(v: Pt, radius: f32) -> Option<(Pt, Pt)> {
    let unit = Pt::with_length(v.x, v.y, 1.0)?.rotate_ccw();
    Some((unit.scale(radius), unit))
}

fn degenerate_vector(v: Pt) -> bool {
    !Pt::can_normalize(v.x, v.y)
}

fn pt_to_line(pt: Pt, start: Pt, end: Pt) -> f32 {
    let dxy = end - start;
    let ab0 = pt - start;
    let numer = dxy.dot(ab0);
    let denom = dxy.dot(dxy);
    let t = numer / denom;
    if (0.0..=1.0).contains(&t) {
        let hit = Pt::new(start.x * (1.0 - t) + end.x * t, start.y * (1.0 - t) + end.y * t);
        hit.distance_sqd(pt)
    } else {
        pt.distance_sqd(start)
    }
}

fn pt_to_tangent_line(pt: Pt, start: Pt, tangent: Pt) -> f32 {
    let ab0 = pt - start;
    let numer = tangent.dot(ab0);
    let denom = tangent.dot(tangent);
    let t = numer / denom;
    if (0.0..=1.0).contains(&t) {
        let hit = start + tangent * t;
        hit.distance_sqd(pt)
    } else {
        pt.distance_sqd(start)
    }
}

fn cubic_in_line(cubic: &[Pt; 4]) -> bool {
    let mut pt_max = -1.0f32;
    let (mut outer1, mut outer2) = (0usize, 0usize);
    for index in 0..3 {
        for inner in index + 1..4 {
            let d = cubic[inner] - cubic[index];
            let m = d.x.abs().max(d.y.abs());
            if pt_max < m {
                outer1 = index;
                outer2 = inner;
                pt_max = m;
            }
        }
    }
    let mid1 = (1 + (2 >> outer2)) >> outer1;
    let mid2 = outer1 ^ outer2 ^ mid1;
    let slop = pt_max * pt_max * 0.00001;
    pt_to_line(cubic[mid1], cubic[outer1], cubic[outer2]) <= slop && pt_to_line(cubic[mid2], cubic[outer1], cubic[outer2]) <= slop
}

fn quad_in_line(quad: &[Pt; 3]) -> bool {
    let mut pt_max = -1.0f32;
    let (mut outer1, mut outer2) = (0usize, 0usize);
    for index in 0..2 {
        for inner in index + 1..3 {
            let d = quad[inner] - quad[index];
            let m = d.x.abs().max(d.y.abs());
            if pt_max < m {
                outer1 = index;
                outer2 = inner;
                pt_max = m;
            }
        }
    }
    let mid = outer1 ^ outer2 ^ 3;
    let slop = pt_max * pt_max * 0.000005;
    pt_to_line(quad[mid], quad[outer1], quad[outer2]) <= slop
}

/// The roots and how many there are.
fn intersect_quad_ray(line: [Pt; 2], quad: &[Pt; 3]) -> ([f32; 2], usize) {
    let vec = line[1] - line[0];
    let r = [vec.cross(quad[0] - line[0]), vec.cross(quad[1] - line[0]), vec.cross(quad[2] - line[0])];
    let mut a = r[2];
    let mut b = r[1];
    let c = r[0];
    a += c - 2.0 * b;
    b -= c;
    geometry::unit_quad_roots(a, 2.0 * b, c)
}

fn points_within_dist(near: Pt, far: Pt, limit: f32) -> bool {
    near.distance_sqd(far) <= limit * limit
}

fn sharp_angle(quad: &[Pt; 3]) -> bool {
    let mut smaller = quad[1] - quad[0];
    let mut larger = quad[1] - quad[2];
    let smaller_len = smaller.length_sqd();
    let mut larger_len = larger.length_sqd();
    if smaller_len > larger_len {
        core::mem::swap(&mut smaller, &mut larger);
        larger_len = smaller_len;
    }
    if !smaller.set_length(larger_len) {
        return false;
    }
    smaller.dot(larger) > 0.0
}

impl Stroker {
    fn new(radius: f32, miter_limit: f32, cap: Cap, mut join: Join, res_scale: f32) -> Self {
        let mut inv_miter_limit = 0.0;
        if join == Join::Miter {
            if miter_limit <= 1.0 {
                join = Join::Bevel;
            } else {
                inv_miter_limit = 1.0 / miter_limit;
            }
        }
        let inv_res_scale = 1.0 / (res_scale * 4.0);
        Self {
            radius,
            inv_miter_limit,
            res_scale,
            inv_res_scale,
            inv_res_scale_squared: inv_res_scale * inv_res_scale,
            first_normal: Pt::default(),
            prev_normal: Pt::default(),
            first_unit_normal: Pt::default(),
            prev_unit_normal: Pt::default(),
            first_pt: Pt::default(),
            prev_pt: Pt::default(),
            first_outer_pt: Pt::default(),
            first_outer_pt_index: 0,
            segment_count: -1,
            prev_is_line: false,
            cap,
            join,
            inner: SkPath::new(),
            outer: SkPath::new(),
            cusper: SkPath::new(),
            stroke_type: StrokeType::Outer,
            recursion_depth: 0,
            found_tangents: false,
            join_completed: false,
        }
    }

    fn pre_join_to(&mut self, curr: Pt, curr_is_line: bool) -> Option<(Pt, Pt)> {
        let (normal, unit) = match set_normal_unit_normal(self.prev_pt, curr, self.res_scale, self.radius) {
            Some(n) => n,
            None => {
                if self.cap == Cap::Butt {
                    return None;
                }
                (Pt::new(self.radius, 0.0), Pt::new(1.0, 0.0))
            }
        };
        if self.segment_count == 0 {
            self.first_normal = normal;
            self.first_unit_normal = unit;
            self.first_outer_pt = self.prev_pt + normal;
            self.outer.move_to(self.first_outer_pt);
            self.inner.move_to(self.prev_pt - normal);
        } else {
            join(self.join, &mut self.outer, &mut self.inner, self.prev_unit_normal, self.prev_pt, unit, self.radius, self.inv_miter_limit, self.prev_is_line, curr_is_line);
        }
        self.prev_is_line = curr_is_line;
        Some((normal, unit))
    }

    fn post_join_to(&mut self, curr: Pt, normal: Pt, unit: Pt) {
        self.join_completed = true;
        self.prev_pt = curr;
        self.prev_unit_normal = unit;
        self.prev_normal = normal;
        self.segment_count += 1;
    }

    fn finish_contour(&mut self, close: bool, curr_is_line: bool) {
        if self.segment_count > 0 {
            if close {
                join(self.join, &mut self.outer, &mut self.inner, self.prev_unit_normal, self.prev_pt, self.first_unit_normal, self.radius, self.inv_miter_limit, self.prev_is_line, curr_is_line);
                self.outer.close();
                // fCanIgnoreCenter is false for stroke-only paints.
                if let Some(pt) = self.inner.last_pt() {
                    self.outer.move_to(pt);
                    let inner = core::mem::take(&mut self.inner);
                    self.outer.reverse_path_to(&inner);
                    self.outer.close();
                }
            } else if let Some(pt) = self.inner.last_pt() {
                cap(self.cap, &mut self.outer, self.prev_pt, self.prev_normal, pt, curr_is_line);
                let inner = core::mem::take(&mut self.inner);
                self.outer.reverse_path_to(&inner);
                cap(self.cap, &mut self.outer, self.first_pt, -self.first_normal, self.first_outer_pt, self.prev_is_line);
                self.outer.close();
            }
            if !self.cusper.is_empty() {
                let c = core::mem::take(&mut self.cusper);
                self.outer.add_path(&c);
            }
        }
        self.inner = SkPath::new();
        self.segment_count = -1;
        self.first_outer_pt_index = self.outer.pts.len();
    }

    fn move_to(&mut self, p: Pt) {
        if self.segment_count > 0 {
            self.finish_contour(false, false);
        }
        self.segment_count = 0;
        self.first_pt = p;
        self.prev_pt = p;
        self.join_completed = false;
    }

    fn line_to_pts(&mut self, curr: Pt, normal: Pt) {
        self.outer.line_to(curr + normal);
        self.inner.line_to(curr - normal);
    }

    fn line_to(&mut self, curr: Pt, has_valid_tangent: Option<&dyn Fn() -> bool>) {
        let teeny = self.prev_pt.equals_within(curr, NEARLY_ZERO * self.inv_res_scale);
        if self.cap == Cap::Butt && teeny {
            return;
        }
        if teeny && (self.join_completed || has_valid_tangent.is_some_and(|f| f())) {
            return;
        }
        let Some((normal, unit)) = self.pre_join_to(curr, true) else { return };
        self.line_to_pts(curr, normal);
        self.post_join_to(curr, normal, unit);
    }

    fn sink(&mut self) -> &mut SkPath {
        if self.stroke_type == StrokeType::Outer { &mut self.outer } else { &mut self.inner }
    }

    fn init_quad(&mut self, t: StrokeType, q: &mut QuadConstruct, start: f32, end: f32) {
        self.stroke_type = t;
        self.found_tangents = false;
        self.recursion_depth = 0;
        q.init(start, end);
    }

    fn set_ray_pts(&self, t_pt: Pt, mut dxy: Pt) -> (Pt, Pt) {
        if !dxy.set_length(self.radius) {
            dxy = Pt::new(self.radius, 0.0);
        }
        let flip = if self.stroke_type == StrokeType::Outer { 1.0 } else { -1.0 };
        let on = Pt::new(t_pt.x + flip * dxy.y, t_pt.y - flip * dxy.x);
        (on, dxy)
    }

    fn conic_perp_ray(&self, c: &Conic, t: f32) -> (Pt, Pt, Pt) {
        let t_pt = c.eval(t);
        let mut dxy = c.eval_tangent(t);
        if dxy.is_zero() {
            dxy = c.pts[2] - c.pts[0];
        }
        let (on, tan) = self.set_ray_pts(t_pt, dxy);
        (t_pt, on, tan)
    }

    fn conic_quad_ends(&self, c: &Conic, q: &mut QuadConstruct) {
        if !q.start_set {
            let (_, on, tan) = self.conic_perp_ray(c, q.start_t);
            q.quad[0] = on;
            q.tangent_start = tan;
            q.start_set = true;
        }
        if !q.end_set {
            let (_, on, tan) = self.conic_perp_ray(c, q.end_t);
            q.quad[2] = on;
            q.tangent_end = tan;
            q.end_set = true;
        }
    }

    fn cubic_perp_ray(&self, cubic: &[Pt; 4], t: f32) -> (Pt, Pt, Pt) {
        let t_pt = geometry::eval_cubic(cubic, t);
        let mut dxy = geometry::eval_cubic_tangent(cubic, t);
        if dxy.is_zero() {
            let mut c_pts = *cubic;
            if t.abs() <= NEARLY_ZERO {
                dxy = cubic[2] - cubic[0];
            } else if (1.0 - t).abs() <= NEARLY_ZERO {
                dxy = cubic[3] - cubic[1];
            } else {
                let chopped = geometry::chop_cubic_at(cubic, t);
                dxy = chopped[3] - chopped[2];
                if dxy.is_zero() {
                    dxy = chopped[3] - chopped[1];
                    c_pts = [chopped[0], chopped[1], chopped[2], chopped[3]];
                }
            }
            if dxy.is_zero() {
                dxy = c_pts[3] - c_pts[0];
            }
        }
        let (on, tan) = self.set_ray_pts(t_pt, dxy);
        (t_pt, on, tan)
    }

    fn cubic_quad_ends(&self, cubic: &[Pt; 4], q: &mut QuadConstruct) {
        if !q.start_set {
            let (_, on, tan) = self.cubic_perp_ray(cubic, q.start_t);
            q.quad[0] = on;
            q.tangent_start = tan;
            q.start_set = true;
        }
        if !q.end_set {
            let (_, on, tan) = self.cubic_perp_ray(cubic, q.end_t);
            q.quad[2] = on;
            q.tangent_end = tan;
            q.end_set = true;
        }
    }

    fn quad_perp_ray(&self, quad: &[Pt; 3], t: f32) -> (Pt, Pt, Pt) {
        let t_pt = geometry::eval_quad(quad, t);
        let mut dxy = geometry::eval_quad_tangent(quad, t);
        if dxy.is_zero() {
            dxy = quad[2] - quad[0];
        }
        let (on, tan) = self.set_ray_pts(t_pt, dxy);
        (t_pt, on, tan)
    }

    fn intersect_ray(&self, q: &mut QuadConstruct, ctrl_pt: bool) -> ResultType {
        let start = q.quad[0];
        let end = q.quad[2];
        let a_len = q.tangent_start;
        let b_len = q.tangent_end;
        let denom = a_len.cross(b_len);
        if denom == 0.0 || !denom.is_finite() {
            q.opposite_tangents = a_len.dot(b_len) < 0.0;
            return ResultType::Degenerate;
        }
        q.opposite_tangents = false;
        let ab0 = start - end;
        let mut numer_a = b_len.cross(ab0);
        let numer_b = a_len.cross(ab0);
        if (numer_a >= 0.0) == (numer_b >= 0.0) {
            let dist1 = pt_to_tangent_line(start, end, q.tangent_end);
            let dist2 = pt_to_tangent_line(end, start, q.tangent_start);
            if dist1.max(dist2) <= self.inv_res_scale_squared {
                return ResultType::Degenerate;
            }
            return ResultType::Split;
        }
        numer_a /= denom;
        let valid = numer_a > numer_a - 1.0;
        if valid {
            if ctrl_pt {
                q.quad[1] = start + q.tangent_start * numer_a;
            }
            return ResultType::Quad;
        }
        q.opposite_tangents = a_len.dot(b_len) < 0.0;
        ResultType::Degenerate
    }

    fn tangents_meet(&self, cubic: &[Pt; 4], q: &mut QuadConstruct) -> ResultType {
        self.cubic_quad_ends(cubic, q);
        self.intersect_ray(q, false)
    }

    fn pt_in_quad_bounds(&self, quad: &[Pt; 3], pt: Pt) -> bool {
        let x_min = quad[0].x.min(quad[1].x).min(quad[2].x);
        if pt.x + self.inv_res_scale < x_min {
            return false;
        }
        let x_max = quad[0].x.max(quad[1].x).max(quad[2].x);
        if pt.x - self.inv_res_scale > x_max {
            return false;
        }
        let y_min = quad[0].y.min(quad[1].y).min(quad[2].y);
        if pt.y + self.inv_res_scale < y_min {
            return false;
        }
        let y_max = quad[0].y.max(quad[1].y).max(quad[2].y);
        if pt.y - self.inv_res_scale > y_max {
            return false;
        }
        true
    }

    fn stroke_close_enough(&self, stroke: &[Pt; 3], ray: [Pt; 2], q: &QuadConstruct) -> ResultType {
        let stroke_mid = geometry::eval_quad(stroke, 0.5);
        if points_within_dist(ray[0], stroke_mid, self.inv_res_scale) {
            if sharp_angle(&q.quad) {
                return ResultType::Split;
            }
            return ResultType::Quad;
        }
        if !self.pt_in_quad_bounds(stroke, ray[0]) {
            return ResultType::Split;
        }
        let (roots, count) = intersect_quad_ray(ray, stroke);
        if count != 1 {
            return ResultType::Split;
        }
        let quad_pt = geometry::eval_quad(stroke, roots[0]);
        let error = self.inv_res_scale * (1.0 - (roots[0] - 0.5).abs() * 2.0);
        if points_within_dist(ray[0], quad_pt, error) {
            if sharp_angle(&q.quad) {
                return ResultType::Split;
            }
            return ResultType::Quad;
        }
        ResultType::Split
    }

    fn compare_quad_cubic(&self, cubic: &[Pt; 4], q: &mut QuadConstruct) -> ResultType {
        self.cubic_quad_ends(cubic, q);
        let r = self.intersect_ray(q, true);
        if r != ResultType::Quad {
            return r;
        }
        let (on_curve, ray0, _) = self.cubic_perp_ray(cubic, q.mid_t);
        self.stroke_close_enough(&q.quad.clone(), [ray0, on_curve], q)
    }

    fn compare_quad_conic(&self, c: &Conic, q: &mut QuadConstruct) -> ResultType {
        self.conic_quad_ends(c, q);
        let r = self.intersect_ray(q, true);
        if r != ResultType::Quad {
            return r;
        }
        let (on_curve, ray0, _) = self.conic_perp_ray(c, q.mid_t);
        self.stroke_close_enough(&q.quad.clone(), [ray0, on_curve], q)
    }

    fn compare_quad_quad(&self, quad: &[Pt; 3], q: &mut QuadConstruct) -> ResultType {
        if !q.start_set {
            let (_, on, tan) = self.quad_perp_ray(quad, q.start_t);
            q.quad[0] = on;
            q.tangent_start = tan;
            q.start_set = true;
        }
        if !q.end_set {
            let (_, on, tan) = self.quad_perp_ray(quad, q.end_t);
            q.quad[2] = on;
            q.tangent_end = tan;
            q.end_set = true;
        }
        let r = self.intersect_ray(q, true);
        if r != ResultType::Quad {
            return r;
        }
        let (on_curve, ray0, _) = self.quad_perp_ray(quad, q.mid_t);
        self.stroke_close_enough(&q.quad.clone(), [ray0, on_curve], q)
    }

    fn add_degenerate_line(&mut self, q: &QuadConstruct) {
        let p = q.quad[2];
        self.sink().line_to(p);
    }

    fn cubic_mid_on_line(&self, cubic: &[Pt; 4], q: &QuadConstruct) -> bool {
        let (_, mid, _) = self.cubic_perp_ray(cubic, q.mid_t);
        pt_to_line(mid, q.quad[0], q.quad[2]) < self.inv_res_scale_squared
    }

    fn cubic_stroke(&mut self, cubic: &[Pt; 4], q: &mut QuadConstruct) -> bool {
        if !self.found_tangents {
            let r = self.tangents_meet(cubic, q);
            if r != ResultType::Quad {
                if (r == ResultType::Degenerate || points_within_dist(q.quad[0], q.quad[2], self.inv_res_scale)) && self.cubic_mid_on_line(cubic, q) {
                    self.add_degenerate_line(q);
                    return true;
                }
            } else {
                self.found_tangents = true;
            }
        }
        if self.found_tangents {
            let r = self.compare_quad_cubic(cubic, q);
            if r == ResultType::Quad {
                let (c, e) = (q.quad[1], q.quad[2]);
                self.sink().quad_to(c, e);
                return true;
            }
            if r == ResultType::Degenerate && !q.opposite_tangents {
                self.add_degenerate_line(q);
                return true;
            }
        }
        if !q.quad[2].is_finite() {
            return false;
        }
        self.recursion_depth += 1;
        if self.recursion_depth > RECURSIVE_LIMITS[self.found_tangents as usize + TANGENT_LIMIT] {
            self.add_degenerate_line(q);
            self.recursion_depth -= 1;
            return true;
        }
        let mut half = QuadConstruct::default();
        if !half.init_with_start(q) {
            self.add_degenerate_line(q);
            self.recursion_depth -= 1;
            return true;
        }
        if !self.cubic_stroke(cubic, &mut half) {
            return false;
        }
        if !half.init_with_end(q) {
            self.add_degenerate_line(q);
            self.recursion_depth -= 1;
            return true;
        }
        if !self.cubic_stroke(cubic, &mut half) {
            return false;
        }
        self.recursion_depth -= 1;
        true
    }

    fn conic_stroke(&mut self, c: &Conic, q: &mut QuadConstruct) -> bool {
        let r = self.compare_quad_conic(c, q);
        if r == ResultType::Quad {
            let (cp, e) = (q.quad[1], q.quad[2]);
            self.sink().quad_to(cp, e);
            return true;
        }
        if r == ResultType::Degenerate {
            self.add_degenerate_line(q);
            return true;
        }
        if !q.quad[2].is_finite() {
            return false;
        }
        self.recursion_depth += 1;
        if self.recursion_depth > RECURSIVE_LIMITS[CONIC_LIMIT] {
            self.add_degenerate_line(q);
            self.recursion_depth -= 1;
            return true;
        }
        let mut half = QuadConstruct::default();
        if !half.init_with_start(q) {
            self.add_degenerate_line(q);
            self.recursion_depth -= 1;
            return true;
        }
        if !self.conic_stroke(c, &mut half) {
            return false;
        }
        if !half.init_with_end(q) {
            self.add_degenerate_line(q);
            self.recursion_depth -= 1;
            return true;
        }
        if !self.conic_stroke(c, &mut half) {
            return false;
        }
        self.recursion_depth -= 1;
        true
    }

    fn quad_stroke(&mut self, quad: &[Pt; 3], q: &mut QuadConstruct) -> bool {
        let r = self.compare_quad_quad(quad, q);
        if r == ResultType::Quad {
            let (c, e) = (q.quad[1], q.quad[2]);
            self.sink().quad_to(c, e);
            return true;
        }
        if r == ResultType::Degenerate {
            self.add_degenerate_line(q);
            return true;
        }
        if !q.quad[2].is_finite() {
            return false;
        }
        self.recursion_depth += 1;
        if self.recursion_depth > RECURSIVE_LIMITS[QUAD_LIMIT] {
            self.add_degenerate_line(q);
            self.recursion_depth -= 1;
            return true;
        }
        let mut half = QuadConstruct::default();
        if !half.init_with_start(q) {
            self.add_degenerate_line(q);
            self.recursion_depth -= 1;
            return true;
        }
        if !self.quad_stroke(quad, &mut half) {
            return false;
        }
        if !half.init_with_end(q) {
            self.add_degenerate_line(q);
            self.recursion_depth -= 1;
            return true;
        }
        if !self.quad_stroke(quad, &mut half) {
            return false;
        }
        self.recursion_depth -= 1;
        true
    }

    fn with_round_join(&mut self, f: impl FnOnce(&mut Self)) {
        let saved = self.join;
        self.join = Join::Round;
        f(self);
        self.join = saved;
    }

    fn quad_to(&mut self, p1: Pt, p2: Pt) {
        let quad = [self.prev_pt, p1, p2];
        let (reduction, red_pt) = check_quad_linear(&quad);
        match reduction {
            Reduction::Point | Reduction::Line => return self.line_to(p2, None),
            Reduction::Degenerate => {
                self.line_to(red_pt, None);
                self.with_round_join(|s| s.line_to(p2, None));
                return;
            }
            _ => {}
        }
        let Some((normal_ab, unit_ab)) = self.pre_join_to(p1, false) else {
            return self.line_to(p2, None);
        };
        let mut q = QuadConstruct::default();
        self.init_quad(StrokeType::Outer, &mut q, 0.0, 1.0);
        self.quad_stroke(&quad, &mut q);
        self.init_quad(StrokeType::Inner, &mut q, 0.0, 1.0);
        self.quad_stroke(&quad, &mut q);
        let (normal_bc, unit_bc) = set_normal_unit_normal(quad[1], quad[2], self.res_scale, self.radius).unwrap_or((normal_ab, unit_ab));
        self.post_join_to(p2, normal_bc, unit_bc);
    }

    fn conic_to(&mut self, p1: Pt, p2: Pt, w: f32) {
        let conic = Conic::new([self.prev_pt, p1, p2], w);
        let (reduction, red_pt) = check_conic_linear(&conic);
        match reduction {
            Reduction::Point | Reduction::Line => return self.line_to(p2, None),
            Reduction::Degenerate => {
                self.line_to(red_pt, None);
                self.with_round_join(|s| s.line_to(p2, None));
                return;
            }
            _ => {}
        }
        let Some((normal_ab, unit_ab)) = self.pre_join_to(p1, false) else {
            return self.line_to(p2, None);
        };
        let mut q = QuadConstruct::default();
        self.init_quad(StrokeType::Outer, &mut q, 0.0, 1.0);
        self.conic_stroke(&conic, &mut q);
        self.init_quad(StrokeType::Inner, &mut q, 0.0, 1.0);
        self.conic_stroke(&conic, &mut q);
        let (normal_bc, unit_bc) = set_normal_unit_normal(conic.pts[1], conic.pts[2], self.res_scale, self.radius).unwrap_or((normal_ab, unit_ab));
        self.post_join_to(p2, normal_bc, unit_bc);
    }

    fn cubic_to(&mut self, p1: Pt, p2: Pt, p3: Pt) {
        let cubic = [self.prev_pt, p1, p2, p3];
        let (reduction, red, tangent_pt) = check_cubic_linear(&cubic);
        match reduction {
            Reduction::Point | Reduction::Line => return self.line_to(p3, None),
            Reduction::Degenerate | Reduction::Degenerate2 | Reduction::Degenerate3 => {
                self.line_to(red[0], None);
                self.with_round_join(|s| {
                    if reduction >= Reduction::Degenerate2 {
                        s.line_to(red[1], None);
                    }
                    if reduction == Reduction::Degenerate3 {
                        s.line_to(red[2], None);
                    }
                    s.line_to(p3, None);
                });
                return;
            }
            Reduction::Quad => {}
        }
        let Some((normal_ab, unit_ab)) = self.pre_join_to(tangent_pt, false) else {
            return self.line_to(p3, None);
        };
        let ts = geometry::find_cubic_inflections(&cubic);
        let mut last_t = 0.0;
        for index in 0..=ts.len() {
            let next_t = if index < ts.len() { ts[index] } else { 1.0 };
            let mut q = QuadConstruct::default();
            self.init_quad(StrokeType::Outer, &mut q, last_t, next_t);
            self.cubic_stroke(&cubic, &mut q);
            self.init_quad(StrokeType::Inner, &mut q, last_t, next_t);
            self.cubic_stroke(&cubic, &mut q);
            last_t = next_t;
        }
        let cusp = geometry::find_cubic_cusp(&cubic);
        if cusp > 0.0 {
            let loc = geometry::eval_cubic(&cubic, cusp);
            let r = self.radius;
            self.cusper.add_oval((loc.x - r, loc.y - r, loc.x + r, loc.y + r), Dir::Cw, 1);
        }
        let (normal_cd, unit_cd) = cubic_end_normal(&cubic, normal_ab, unit_ab, self.radius);
        self.post_join_to(p3, normal_cd, unit_cd);
    }

    fn has_only_move_to(&self) -> bool {
        self.segment_count == 0
    }

    fn is_current_contour_empty(&self) -> bool {
        zero_length_since(&self.inner.pts, 0) && zero_length_since(&self.outer.pts, self.first_outer_pt_index)
    }
}

fn zero_length_since(pts: &[Pt], start: usize) -> bool {
    if pts.len() < start + 2 {
        return true;
    }
    let first = pts[start];
    pts[start + 1..].iter().all(|p| *p == first)
}

fn cubic_end_normal(cubic: &[Pt; 4], normal_ab: Pt, unit_ab: Pt, radius: f32) -> (Pt, Pt) {
    let mut ab = cubic[1] - cubic[0];
    let mut cd = cubic[3] - cubic[2];
    let mut deg_ab = degenerate_vector(ab);
    let mut deg_cd = degenerate_vector(cd);
    if deg_ab && deg_cd {
        return (normal_ab, unit_ab);
    }
    if deg_ab {
        ab = cubic[2] - cubic[0];
        deg_ab = degenerate_vector(ab);
    }
    if deg_cd {
        cd = cubic[3] - cubic[1];
        deg_cd = degenerate_vector(cd);
    }
    if deg_ab || deg_cd {
        return (normal_ab, unit_ab);
    }
    set_normal_unit_normal_vec(cd, radius).unwrap_or((normal_ab, unit_ab))
}

fn check_quad_linear(quad: &[Pt; 3]) -> (Reduction, Pt) {
    let deg_ab = degenerate_vector(quad[1] - quad[0]);
    let deg_bc = degenerate_vector(quad[2] - quad[1]);
    if deg_ab & deg_bc {
        return (Reduction::Point, Pt::default());
    }
    if deg_ab | deg_bc {
        return (Reduction::Line, Pt::default());
    }
    if !quad_in_line(quad) {
        return (Reduction::Quad, Pt::default());
    }
    let t = geometry::find_quad_max_curvature(quad);
    if t == 0.0 || t == 1.0 {
        return (Reduction::Line, Pt::default());
    }
    (Reduction::Degenerate, geometry::eval_quad(quad, t))
}

fn check_conic_linear(c: &Conic) -> (Reduction, Pt) {
    let deg_ab = degenerate_vector(c.pts[1] - c.pts[0]);
    let deg_bc = degenerate_vector(c.pts[2] - c.pts[1]);
    if deg_ab & deg_bc {
        return (Reduction::Point, Pt::default());
    }
    if deg_ab | deg_bc {
        return (Reduction::Line, Pt::default());
    }
    if !quad_in_line(&c.pts) {
        return (Reduction::Quad, Pt::default());
    }
    let t = geometry::find_quad_max_curvature(&c.pts);
    if t == 0.0 || t.is_nan() {
        return (Reduction::Line, Pt::default());
    }
    (Reduction::Degenerate, c.eval(t))
}

fn check_cubic_linear(cubic: &[Pt; 4]) -> (Reduction, [Pt; 3], Pt) {
    let deg_ab = degenerate_vector(cubic[1] - cubic[0]);
    let deg_bc = degenerate_vector(cubic[2] - cubic[1]);
    let deg_cd = degenerate_vector(cubic[3] - cubic[2]);
    let mut red = [Pt::default(); 3];
    if deg_ab & deg_bc & deg_cd {
        return (Reduction::Point, red, Pt::default());
    }
    if deg_ab as i32 + deg_bc as i32 + deg_cd as i32 == 2 {
        return (Reduction::Line, red, Pt::default());
    }
    if !cubic_in_line(cubic) {
        let tangent = if deg_ab { cubic[2] } else { cubic[1] };
        return (Reduction::Quad, red, tangent);
    }
    let mut count = 0;
    for t in geometry::find_cubic_max_curvature(cubic) {
        if 0.0 >= t || t >= 1.0 {
            continue;
        }
        let p = geometry::eval_cubic(cubic, t);
        if p != cubic[0] && p != cubic[3] {
            red[count] = p;
            count += 1;
        }
    }
    let r = match count {
        0 => Reduction::Line,
        1 => Reduction::Degenerate,
        2 => Reduction::Degenerate2,
        _ => Reduction::Degenerate3,
    };
    (r, red, Pt::default())
}

// ------------------------------------------------------------------ SkStroke

/// `SkStroke::strokePath` (stroke only, no fill): the outline to fill (non-zero).
pub(crate) fn stroke_path(src: &SkPath, rec: &StrokeRec) -> SkPath {
    let radius = rec.width / 2.0;
    if radius <= 0.0 {
        return SkPath::new();
    }
    if let Some((rect, true, dir)) = src.is_rect() {
        return stroke_rect(rect, dir, rec);
    }
    let mut s = Stroker::new(radius, rec.miter_limit, rec.cap, rec.join, rec.res_scale);
    // `SkPathStroker`'s estimate, so the two sides do not grow point by point: the outline is
    // the inner side, the outer side and the joins.
    s.outer.pts.reserve(src.pts.len() * 3);
    s.outer.verbs.reserve(src.verbs.len() * 3);
    s.inner.pts.reserve(src.pts.len());
    s.inner.verbs.reserve(src.verbs.len());
    let segs = src.iter_segments();
    let mut last_segment = Verb::Move;
    for (i, seg) in segs.iter().enumerate() {
        match *seg {
            Seg::Move(p) => s.move_to(p),
            Seg::Line(_, p) => {
                let rest = &segs[i + 1..];
                let tangent = || has_valid_tangent(rest);
                s.line_to(p, Some(&tangent));
                last_segment = Verb::Line;
            }
            Seg::Quad(q) => {
                s.quad_to(q[1], q[2]);
                last_segment = Verb::Quad;
            }
            Seg::Conic(q, w) => {
                s.conic_to(q[1], q[2], w);
                last_segment = Verb::Conic;
            }
            Seg::Cubic(c) => {
                s.cubic_to(c[1], c[2], c[3]);
                last_segment = Verb::Cubic;
            }
            Seg::Close => {
                if rec.cap != Cap::Butt {
                    if s.has_only_move_to() {
                        let p = s.first_pt;
                        s.line_to(p, None);
                        last_segment = Verb::Line;
                        continue;
                    }
                    if s.is_current_contour_empty() {
                        last_segment = Verb::Line;
                        continue;
                    }
                }
                s.finish_contour(true, last_segment == Verb::Line);
            }
        }
    }
    s.finish_contour(false, last_segment == Verb::Line);
    let mut out = core::mem::take(&mut s.outer);
    if src.pts.len() == 2 {
        out.known_convex = true;
    }
    out
}

fn has_valid_tangent(rest: &[Seg]) -> bool {
    for seg in rest {
        match *seg {
            Seg::Move(_) | Seg::Close => return false,
            Seg::Line(a, b) => {
                if a == b {
                    continue;
                }
                return true;
            }
            Seg::Quad(q) | Seg::Conic(q, _) => {
                if q[0] == q[1] && q[0] == q[2] {
                    continue;
                }
                return true;
            }
            Seg::Cubic(c) => {
                if c[0] == c[1] && c[0] == c[2] && c[0] == c[3] {
                    continue;
                }
                return true;
            }
        }
    }
    false
}

/// `SkStroke::strokeRect`.
fn stroke_rect((l, t, r, b): (f32, f32, f32, f32), mut dir: Dir, rec: &StrokeRec) -> SkPath {
    let mut dst = SkPath::new();
    let radius = rec.width / 2.0;
    let rw = r - l;
    let rh = b - t;
    if (rw < 0.0) ^ (rh < 0.0) {
        dir = if dir == Dir::Cw { Dir::Ccw } else { Dir::Cw };
    }
    let (l, r) = (l.min(r), l.max(r));
    let (t, b) = (t.min(b), t.max(b));
    let rw = r - l;
    let rh = b - t;
    let outer = (l - radius, t - radius, r + radius, b + radius);
    let mut join = rec.join;
    if join == Join::Miter && rec.miter_limit < core::f32::consts::SQRT_2 {
        join = Join::Bevel;
    }
    match join {
        Join::Miter => dst.add_rect(outer, dir, 0),
        Join::Bevel => {
            let (ol, ot, or, ob) = outer;
            let mut pts = [
                Pt::new(l, ot),
                Pt::new(r, ot),
                Pt::new(or, t),
                Pt::new(or, b),
                Pt::new(r, ob),
                Pt::new(l, ob),
                Pt::new(ol, b),
                Pt::new(ol, t),
            ];
            if dir == Dir::Ccw {
                pts.reverse();
            }
            dst.move_to(pts[0]);
            for p in &pts[1..] {
                dst.line_to(*p);
            }
            dst.close();
        }
        Join::Round => dst.add_rrect(outer, radius, radius, dir, if dir == Dir::Cw { 6 } else { 7 }),
    }
    if rec.width < rw.min(rh) {
        let inner = (l + radius, t + radius, r - radius, b - radius);
        dst.add_rect(inner, if dir == Dir::Cw { Dir::Ccw } else { Dir::Cw }, 0);
    }
    dst
}
