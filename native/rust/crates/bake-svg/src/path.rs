use std::{f64::consts::PI, fmt};

use crate::{Point, Rect, number::Scanner};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum PathCommand {
    MoveTo(Point),
    LineTo(Point),
    QuadTo {
        control: Point,
        end: Point,
    },
    CubicTo {
        control1: Point,
        control2: Point,
        end: Point,
    },
    /// A rational quadratic (Skia's conic): how Chromium builds arcs, ovals and rounded
    /// rectangles (`SkPath::arcTo` / `addOval` / `addRRect`, weight cos(θ/2)).
    ConicTo {
        control: Point,
        end: Point,
        weight: f64,
    },
    Close,
}

use PathCommand::*;

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Path {
    commands: Vec<PathCommand>,
    current: Point,
    start: Point,
}

impl Path {
    pub fn commands(&self) -> &[PathCommand] {
        &self.commands
    }

    pub fn is_empty(&self) -> bool {
        self.commands.is_empty()
    }

    pub fn current_point(&self) -> Point {
        self.current
    }

    /// Tight bounds including Bézier extrema. An empty path has no bounds.
    pub fn bounding_box_of_path(&self) -> Option<Rect> {
        if self.is_empty() {
            return None;
        }
        let mut x = [f64::INFINITY, f64::NEG_INFINITY];
        let mut y = x;
        let mut current = Point::ZERO;
        let mut start = Point::ZERO;
        for &command in self.commands() {
            let end = match command {
                MoveTo(end) => {
                    start = end;
                    end
                }
                LineTo(end) => end,
                QuadTo { control, end } => {
                    include_extrema(&mut x, current.x, control.x, None, end.x);
                    include_extrema(&mut y, current.y, control.y, None, end.y);
                    end
                }
                CubicTo {
                    control1,
                    control2,
                    end,
                } => {
                    include_extrema(&mut x, current.x, control1.x, Some(control2.x), end.x);
                    include_extrema(&mut y, current.y, control1.y, Some(control2.y), end.y);
                    end
                }
                ConicTo { control, end, weight } => {
                    for (c, e) in conic_quads(current, control, end, weight, 1e-3) {
                        include_extrema(&mut x, current.x, c.x, None, e.x);
                        include_extrema(&mut y, current.y, c.y, None, e.y);
                        include(&mut x, e.x);
                        include(&mut y, e.y);
                        current = e;
                    }
                    end
                }
                Close => start,
            };
            include(&mut x, end.x);
            include(&mut y, end.y);
            current = end;
        }
        Some(Rect::new(x[0], y[0], x[1] - x[0], y[1] - y[0]))
    }

    pub(crate) fn move_to(&mut self, end: Point) {
        if end.is_finite() {
            if matches!(self.commands.last(), Some(MoveTo(_))) {
                self.commands.pop();
            }
            self.commands.push(MoveTo(end));
            self.current = end;
            self.start = end;
        }
    }

    pub(crate) fn line_to(&mut self, end: Point) {
        self.push_segment(LineTo(end), end);
    }

    pub(crate) fn quad_to(&mut self, control: Point, end: Point) {
        if control.is_finite() {
            self.push_segment(QuadTo { control, end }, end);
        }
    }

    pub(crate) fn cubic_to(&mut self, control1: Point, control2: Point, end: Point) {
        if control1.is_finite() && control2.is_finite() {
            self.push_segment(
                CubicTo {
                    control1,
                    control2,
                    end,
                },
                end,
            );
        }
    }

    pub(crate) fn conic_to(&mut self, control: Point, end: Point, weight: f64) {
        if control.is_finite() && weight.is_finite() && weight > 0.0 {
            self.push_segment(ConicTo { control, end, weight }, end);
        }
    }

    /// The path with every conic replaced by quadratics within `tolerance` (Skia's
    /// `SkConic::computeQuadPOW2` / `chopIntoQuadsPOW2`), for drawing APIs without conics.
    pub fn conics_to_quads(&self, tolerance: f64) -> Path {
        let mut out = Path::default();
        let mut current = Point::ZERO;
        let mut start = Point::ZERO;
        for &c in self.commands() {
            match c {
                MoveTo(p) => {
                    out.move_to(p);
                    current = p;
                    start = p;
                }
                LineTo(p) | QuadTo { end: p, .. } | CubicTo { end: p, .. } => {
                    out.push_segment(c, p);
                    current = p;
                }
                ConicTo { control, end, weight } => {
                    for (q, e) in conic_quads(current, control, end, weight, tolerance) {
                        out.quad_to(q, e);
                    }
                    current = end;
                }
                Close => {
                    out.close();
                    current = start;
                }
            }
        }
        out
    }

    /// The path with every conic replaced by one cubic (control points at 4w / 3(1 + w) along
    /// the conic's legs: the circle's kappa for a quarter arc).
    pub fn conics_to_cubics(&self) -> Path {
        let mut out = Path::default();
        let mut current = Point::ZERO;
        let mut start = Point::ZERO;
        for &c in self.commands() {
            match c {
                MoveTo(p) => {
                    out.move_to(p);
                    current = p;
                    start = p;
                }
                LineTo(p) | QuadTo { end: p, .. } | CubicTo { end: p, .. } => {
                    out.push_segment(c, p);
                    current = p;
                }
                ConicTo { control, end, weight } => {
                    let k = 4.0 * weight / (3.0 * (1.0 + weight));
                    let lerp = |a: Point, b: Point| Point::new(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
                    out.cubic_to(lerp(current, control), lerp(end, control), end);
                    current = end;
                }
                Close => {
                    out.close();
                    current = start;
                }
            }
        }
        out
    }

    fn push_segment(&mut self, command: PathCommand, end: Point) {
        if !self.is_empty() && end.is_finite() {
            self.commands.push(command);
            self.current = end;
        }
    }

    pub(crate) fn close(&mut self) {
        if !matches!(self.commands.last(), None | Some(Close)) {
            self.commands.push(Close);
            self.current = self.start;
        }
    }
}

fn include(bounds: &mut [f64; 2], value: f64) {
    bounds[0] = bounds[0].min(value);
    bounds[1] = bounds[1].max(value);
}

fn include_extrema(bounds: &mut [f64; 2], p0: f64, p1: f64, p2: Option<f64>, end: f64) {
    let roots = if let Some(p2) = p2 {
        // Normalize the derivative control points before solving its quadratic.
        let d0 = p1 - p0;
        let d1 = p2 - p1;
        let d2 = end - p2;
        let scale = d0.abs().max(d1.abs()).max(d2.abs());
        if scale == 0.0 {
            return;
        }
        let (d0, d1, d2) = (d0 / scale, d1 / scale, d2 / scale);
        let a = d0 - 2.0 * d1 + d2;
        let b = 2.0 * (d1 - d0);
        if a == 0.0 {
            [-d0 / b, f64::NAN]
        } else {
            let root = (b * b - 4.0 * a * d0).sqrt();
            let q = -0.5 * (b + root.copysign(b));
            [q / a, d0 / q]
        }
    } else {
        [(p0 - p1) / ((p0 - p1) + (end - p1)), f64::NAN]
    };
    for t in roots.into_iter().filter(|&t| t > 0.0 && t < 1.0) {
        let lerp = |a: f64, b: f64| a * (1.0 - t) + b * t;
        let left = lerp(p0, p1);
        let value = if let Some(p2) = p2 {
            let mid = lerp(p1, p2);
            let right = lerp(p2, end);
            lerp(lerp(left, mid), lerp(mid, right))
        } else {
            lerp(left, lerp(p1, end))
        };
        include(bounds, value);
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum PathParseError {
    MissingMoveTo,
    UnexpectedCharacter { character: char, offset: usize },
    MissingArguments { command: char, offset: usize },
}

impl fmt::Display for PathParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::MissingMoveTo => write!(f, "SVG path data must start with M or m"),
            Self::UnexpectedCharacter { character, offset } => {
                write!(
                    f,
                    "Unexpected character '{character}' at offset {offset} in SVG path data"
                )
            }
            Self::MissingArguments { command, offset } => {
                write!(
                    f,
                    "Missing arguments for '{command}' at offset {offset} in SVG path data"
                )
            }
        }
    }
}

impl std::error::Error for PathParseError {}

/// Parses SVG path data, converting elliptical arcs to cubic Béziers.
pub fn parse_path(d: &str) -> Result<Path, PathParseError> {
    let mut path = Path::default();
    build(d, &mut path, false)?;
    Ok(path)
}

/// Keeps complete segments up to the first path data error.
pub fn parse_path_partial(d: &str) -> Path {
    let mut path = Path::default();
    let _ = build(d, &mut path, false);
    path
}

/// [`parse_path_partial`] with arcs as Chromium builds them (`SkPath::arcTo`: conics of at
/// most 120°), so they flatten the same way.
pub(crate) fn parse_path_chromium(d: &str) -> Path {
    Path::from_skia(&crate::skia::blink::parse_path(d))
}

impl Path {
    /// The path of a Skia port path (f32 values, exact in f64).
    pub(crate) fn from_skia(p: &crate::skia::SkPath) -> Path {
        use crate::skia::Seg;
        let pt = |p: crate::skia::Pt| Point::new(p.x as f64, p.y as f64);
        let mut out = Path::default();
        for s in p.segments() {
            match s {
                Seg::Move(a) => out.move_to(pt(a)),
                Seg::Line(_, a) => out.line_to(pt(a)),
                Seg::Quad(q) => out.quad_to(pt(q[1]), pt(q[2])),
                Seg::Conic(q, w) => out.conic_to(pt(q[1]), pt(q[2]), w as f64),
                Seg::Cubic(c) => out.cubic_to(pt(c[1]), pt(c[2]), pt(c[3])),
                Seg::Close => out.close(),
            }
        }
        out
    }

    /// The Skia port path of this path (values rounded to f32).
    #[cfg(feature = "raster")]
    pub(crate) fn to_skia(&self) -> crate::skia::SkPath {
        let pt = |p: Point| crate::skia::Pt::new(p.x as f32, p.y as f32);
        let mut out = crate::skia::SkPath::new();
        for c in &self.commands {
            match *c {
                MoveTo(p) => out.move_to(pt(p)),
                LineTo(p) => out.line_to(pt(p)),
                QuadTo { control, end } => out.quad_to(pt(control), pt(end)),
                CubicTo { control1, control2, end } => out.cubic_to(pt(control1), pt(control2), pt(end)),
                ConicTo { control, end, weight } => out.conic_to(pt(control), pt(end), weight as f32),
                Close => out.close(),
            }
        }
        out
    }
}

fn build(d: &str, path: &mut Path, conics: bool) -> Result<(), PathParseError> {
    use PathParseError::*;
    let mut s = Scanner::new(d);
    let mut command = 0;
    let mut current = Point::ZERO;
    let mut start = Point::ZERO;
    let mut last_cubic: Option<Point> = None;
    let mut last_quad: Option<Point> = None;
    let mut needs_move = false;

    loop {
        s.separators();
        let Some(c) = s.peek() else { return Ok(()) };
        let offset = s.index;
        if matches!(
            c.to_ascii_lowercase(),
            b'm' | b'l' | b'h' | b'v' | b'c' | b's' | b'q' | b't' | b'a' | b'z'
        ) {
            if command == 0 && !matches!(c, b'M' | b'm') {
                return Err(MissingMoveTo);
            }
            command = c;
            s.index += 1;
        } else if c.is_ascii_digit() || matches!(c, b'-' | b'+' | b'.') {
            command = match command {
                0 => return Err(MissingMoveTo),
                b'M' => b'L',
                b'm' => b'l',
                b'Z' | b'z' => {
                    return Err(UnexpectedCharacter {
                        character: c.into(),
                        offset,
                    });
                }
                previous => previous,
            };
        } else {
            // Swift reports the first byte as a Unicode scalar.
            return Err(UnexpectedCharacter {
                character: c.into(),
                offset,
            });
        }

        let missing = || MissingArguments {
            command: command.into(),
            offset,
        };
        let relative = command.is_ascii_lowercase();
        let base = if relative { current } else { Point::ZERO };
        let point = |s: &mut Scanner<'_>| -> Result<Point, PathParseError> {
            Ok(Point::new(
                base.x + s.number().ok_or_else(missing)?,
                base.y + s.number().ok_or_else(missing)?,
            ))
        };
        let reflect =
            |control: Point| Point::new(2.0 * current.x - control.x, 2.0 * current.y - control.y);
        let segment = match command.to_ascii_lowercase() {
            b'm' => {
                current = point(&mut s)?;
                start = current;
                path.move_to(current);
                needs_move = false;
                last_cubic = None;
                last_quad = None;
                continue;
            }
            b'z' => {
                path.close();
                current = start;
                needs_move = true;
                last_cubic = None;
                last_quad = None;
                continue;
            }
            b'l' => LineTo(point(&mut s)?),
            b'h' => LineTo(Point::new(
                base.x + s.number().ok_or_else(missing)?,
                current.y,
            )),
            b'v' => LineTo(Point::new(
                current.x,
                base.y + s.number().ok_or_else(missing)?,
            )),
            b'c' => CubicTo {
                control1: point(&mut s)?,
                control2: point(&mut s)?,
                end: point(&mut s)?,
            },
            b's' => CubicTo {
                control1: last_cubic.map_or(current, reflect),
                control2: point(&mut s)?,
                end: point(&mut s)?,
            },
            b'q' => QuadTo {
                control: point(&mut s)?,
                end: point(&mut s)?,
            },
            b't' => QuadTo {
                control: last_quad.map_or(current, reflect),
                end: point(&mut s)?,
            },
            b'a' => {
                let radii = SizeAndRotation {
                    rx: s.number().ok_or_else(missing)?,
                    ry: s.number().ok_or_else(missing)?,
                    angle: s.number().ok_or_else(missing)?,
                };
                let large = s.flag().ok_or_else(missing)?;
                let sweep = s.flag().ok_or_else(missing)?;
                let end = point(&mut s)?;
                if needs_move {
                    path.move_to(start);
                    needs_move = false;
                }
                if conics {
                    append_arc_conics(path, current, end, radii, large, sweep);
                } else {
                    append_arc(path, current, end, radii, large, sweep);
                }
                current = end;
                last_cubic = None;
                last_quad = None;
                continue;
            }
            _ => unreachable!(),
        };

        if needs_move {
            path.move_to(start);
            needs_move = false;
        }
        last_cubic = None;
        last_quad = None;
        current = match segment {
            LineTo(end) => {
                path.line_to(end);
                end
            }
            QuadTo { control, end } => {
                path.quad_to(control, end);
                last_quad = Some(control);
                end
            }
            CubicTo {
                control1,
                control2,
                end,
            } => {
                path.cubic_to(control1, control2, end);
                last_cubic = Some(control2);
                end
            }
            _ => unreachable!(),
        };
    }
}

struct SizeAndRotation {
    rx: f64,
    ry: f64,
    angle: f64,
}

/// `SkPath::arcTo` (the SVG form, as Blink draws path arcs): endpoint-to-center conversion
/// in unit-circle space, then conics of at most 120°.
fn append_arc_conics(
    path: &mut Path,
    from: Point,
    to: Point,
    ellipse: SizeAndRotation,
    large: bool,
    sweep: bool,
) {
    let (mut rx, mut ry) = (ellipse.rx.abs(), ellipse.ry.abs());
    if rx == 0.0 || ry == 0.0 || from == to {
        path.line_to(to);
        return;
    }
    let (sin, cos) = crate::geometry::radians(ellipse.angle).sin_cos();
    let (mx, my) = ((from.x - to.x) / 2.0, (from.y - to.y) / 2.0);
    let (tx, ty) = (cos * mx + sin * my, -sin * mx + cos * my);
    let radii_scale = tx * tx / (rx * rx) + ty * ty / (ry * ry);
    if radii_scale > 1.0 {
        let s = radii_scale.sqrt();
        rx *= s;
        ry *= s;
    }
    let to_unit = |p: Point| Point::new((cos * p.x + sin * p.y) / rx, (-sin * p.x + cos * p.y) / ry);
    let (mut u0, mut u1) = (to_unit(from), to_unit(to));
    let (mut dx, mut dy) = (u1.x - u0.x, u1.y - u0.y);
    let d = dx * dx + dy * dy;
    let mut scale = (1.0 / d - 0.25).max(0.0).sqrt();
    if !sweep != large {
        scale = -scale;
    }
    dx *= scale;
    dy *= scale;
    let center = Point::new((u0.x + u1.x) / 2.0 - dy, (u0.y + u1.y) / 2.0 + dx);
    u0 = Point::new(u0.x - center.x, u0.y - center.y);
    u1 = Point::new(u1.x - center.x, u1.y - center.y);
    let theta1 = u0.y.atan2(u0.x);
    let theta2 = u1.y.atan2(u1.x);
    let mut arc = theta2 - theta1;
    if arc < 0.0 && sweep {
        arc += 2.0 * PI;
    } else if arc > 0.0 && !sweep {
        arc -= 2.0 * PI;
    }
    if arc.abs() < PI / 1e6 {
        path.line_to(to);
        return;
    }
    let segments = (arc.abs() / (2.0 * PI / 3.0)).ceil().max(1.0) as usize;
    let width = arc / segments as f64;
    let t = (0.5 * width).tan();
    if !t.is_finite() {
        return;
    }
    let weight = (0.5 + width.cos() * 0.5).sqrt();
    let integer = |v: f64| v == v.floor();
    let expect_integers = (PI / 2.0 - width.abs()).abs() <= 1.0 / 4096.0
        && integer(rx)
        && integer(ry)
        && integer(to.x)
        && integer(to.y);
    let snap = |v: f64| if v.abs() <= 1.0 / 4096.0 { 0.0 } else { v };
    let from_unit = |p: Point| {
        let (x, y) = (p.x * rx, p.y * ry);
        let q = Point::new(cos * x - sin * y, sin * x + cos * y);
        if expect_integers { Point::new(q.x.round(), q.y.round()) } else { q }
    };
    let mut start = theta1;
    for _ in 0..segments {
        let end = start + width;
        let (s, c) = (snap(end.sin()), snap(end.cos()));
        let p1 = Point::new(c + center.x, s + center.y);
        let p0 = Point::new(p1.x + t * s, p1.y - t * c);
        path.conic_to(from_unit(p0), from_unit(p1), weight);
        start = end;
    }
}

/// Quadratics approximating the conic `p0 c p1` (weight `w`) within `tolerance`: Skia's
/// `SkConic::computeQuadPOW2` (at most 2^5) and `chopIntoQuadsPOW2`, y order kept. Each item
/// is (control, end).
pub(crate) fn conic_quads(p0: Point, c: Point, p1: Point, w: f64, tolerance: f64) -> Vec<(Point, Point)> {
    let a = w - 1.0;
    let k = a / (4.0 * (2.0 + a));
    let ex = k * (p0.x - 2.0 * c.x + p1.x);
    let ey = k * (p0.y - 2.0 * c.y + p1.y);
    let mut error = (ex * ex + ey * ey).sqrt();
    let mut pow2 = 0;
    while pow2 < 5 && error > tolerance {
        error *= 0.25;
        pow2 += 1;
    }
    let mut out = Vec::with_capacity(1 << pow2);
    subdivide_conic([p0, c, p1], w, pow2, &mut out);
    out
}

fn subdivide_conic(pts: [Point; 3], w: f64, level: u32, out: &mut Vec<(Point, Point)>) {
    if level == 0 {
        out.push((pts[1], pts[2]));
        return;
    }
    // SkConic::chop at t = 1/2.
    let scale = 1.0 / (1.0 + w);
    let new_w = (0.5 + w * 0.5).sqrt();
    let wp1 = Point::new(w * pts[1].x, w * pts[1].y);
    let m = Point::new((pts[0].x + 2.0 * wp1.x + pts[2].x) * scale * 0.5, (pts[0].y + 2.0 * wp1.y + pts[2].y) * scale * 0.5);
    let mut a = [pts[0], Point::new((pts[0].x + wp1.x) * scale, (pts[0].y + wp1.y) * scale), m];
    let mut b = [m, Point::new((wp1.x + pts[2].x) * scale, (wp1.y + pts[2].y) * scale), pts[2]];
    let between = |a: f64, b: f64, c: f64| (a - b) * (c - b) <= 0.0;
    let (sy, ey) = (pts[0].y, pts[2].y);
    if between(sy, pts[1].y, ey) {
        let my = a[2].y;
        if !between(sy, my, ey) {
            let closer = if (my - sy).abs() < (my - ey).abs() { sy } else { ey };
            a[2].y = closer;
            b[0].y = closer;
        }
        if !between(sy, a[1].y, a[2].y) {
            a[1].y = sy;
        }
        if !between(b[0].y, b[1].y, ey) {
            b[1].y = ey;
        }
    }
    subdivide_conic(a, new_w, level - 1, out);
    subdivide_conic(b, new_w, level - 1, out);
}

/// SVG endpoint-to-center conversion, then cubic segments of at most 90°.
fn append_arc(
    path: &mut Path,
    from: Point,
    to: Point,
    ellipse: SizeAndRotation,
    large: bool,
    sweep: bool,
) {
    if from == to {
        return;
    }
    let (mut rx, mut ry) = (ellipse.rx.abs(), ellipse.ry.abs());
    if rx == 0.0 || ry == 0.0 {
        path.line_to(to);
        return;
    }
    let (sin, cos) = crate::geometry::radians(ellipse.angle).sin_cos();
    let half_x = (from.x - to.x) / 2.0;
    let half_y = (from.y - to.y) / 2.0;
    let x = cos * half_x + sin * half_y;
    let y = -sin * half_x + cos * half_y;
    let lambda = (x * x) / (rx * rx) + (y * y) / (ry * ry);
    if lambda > 1.0 {
        let scale = lambda.sqrt();
        rx *= scale;
        ry *= scale;
    }
    let rx2 = rx * rx;
    let ry2 = ry * ry;
    let num = rx2 * ry2 - rx2 * y * y - ry2 * x * x;
    let den = rx2 * y * y + ry2 * x * x;
    let mut coef = if den > 0.0 {
        (num / den).max(0.0).sqrt()
    } else {
        0.0
    };
    if large == sweep {
        coef = -coef;
    }
    let cx = coef * (rx * y / ry);
    let cy = coef * -(ry * x / rx);
    let center_x = cos * cx - sin * cy + (from.x + to.x) / 2.0;
    let center_y = sin * cx + cos * cy + (from.y + to.y) / 2.0;

    let ux = (x - cx) / rx;
    let uy = (y - cy) / ry;
    let vx = (-x - cx) / rx;
    let vy = (-y - cy) / ry;
    let mut angle = uy.atan2(ux);
    let mut delta = (ux * vy - uy * vx).atan2(ux * vx + uy * vy);
    if !sweep && delta > 0.0 {
        delta -= 2.0 * PI;
    }
    if sweep && delta < 0.0 {
        delta += 2.0 * PI;
    }
    let segments = ((delta.abs() / (PI / 2.0) - 1e-9).ceil() as usize).max(1);
    let step = delta / segments as f64;
    let k = 4.0 / 3.0 * (step / 4.0).tan();
    let map = |ex, ey| {
        Point::new(
            center_x + rx * cos * ex - ry * sin * ey,
            center_y + rx * sin * ex + ry * cos * ey,
        )
    };
    for i in 0..segments {
        let next = angle + step;
        let (s1, c1) = angle.sin_cos();
        let (s2, c2) = next.sin_cos();
        let end = if i + 1 == segments { to } else { map(c2, s2) };
        path.cubic_to(
            map(c1 - k * s1, s1 + k * c1),
            map(c2 + k * s2, s2 - k * c2),
            end,
        );
        angle = next;
    }
}
