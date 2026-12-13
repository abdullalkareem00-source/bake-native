//! How Blink turns SVG geometry into an `SkPath`: the path data parser (`SVGPathStringSource`,
//! `GenericParseNumber` with its float accumulation) and `SVGPathBuilder` (relative coordinates
//! added in float, smooth control points reflected in float, arcs through `SkPathBuilder::arcTo`),
//! and the shapes Blink adds (`addRRect` start 0, `SkPath::Oval`, `addRect`).

use super::{Dir, Pt, SkPath};

fn is_space(c: u8) -> bool {
    matches!(c, b' ' | b'\t' | b'\n' | b'\r' | 0x0c)
}

struct Source<'a> {
    s: &'a [u8],
    i: usize,
}

impl Source<'_> {
    fn skip_spaces(&mut self) {
        while self.i < self.s.len() && is_space(self.s[self.i]) {
            self.i += 1;
        }
    }
    fn skip_spaces_or_comma(&mut self) {
        if self.i < self.s.len() && !is_space(self.s[self.i]) && self.s[self.i] != b',' {
            return;
        }
        self.skip_spaces();
        if self.i < self.s.len() && self.s[self.i] == b',' {
            self.i += 1;
            self.skip_spaces();
        }
    }
    /// `GenericParseNumber<float>` with leading and trailing whitespace allowed.
    fn number(&mut self) -> Option<f32> {
        self.skip_spaces();
        let s = self.s;
        let mut i = self.i;
        let mut sign = 1.0f32;
        if i < s.len() && s[i] == b'+' {
            i += 1;
        } else if i < s.len() && s[i] == b'-' {
            i += 1;
            sign = -1.0;
        }
        if i >= s.len() || (!s[i].is_ascii_digit() && s[i] != b'.') {
            return None;
        }
        let start = i;
        while i < s.len() && s[i].is_ascii_digit() {
            i += 1;
        }
        let mut integer = 0.0f32;
        if i > start {
            let mut multiplier = 1.0f32;
            let mut k = i;
            while k > start {
                integer += multiplier * (s[k - 1] - b'0') as f32;
                multiplier *= 10.0;
                k -= 1;
            }
            if !integer.is_finite() {
                return None;
            }
        }
        let mut decimal = 0.0f32;
        if i < s.len() && s[i] == b'.' {
            i += 1;
            if i >= s.len() || !s[i].is_ascii_digit() {
                return None;
            }
            let mut frac = 1.0f32;
            while i < s.len() && s[i].is_ascii_digit() {
                frac *= 0.1f32;
                decimal += (s[i] - b'0') as f32 * frac;
                i += 1;
            }
        }
        let mut number = integer + decimal;
        number *= sign;
        if i + 1 < s.len() && (s[i] == b'e' || s[i] == b'E') && s[i + 1] != b'x' && s[i + 1] != b'm' {
            i += 1;
            let mut neg = false;
            if s[i] == b'+' {
                i += 1;
            } else if s[i] == b'-' {
                i += 1;
                neg = true;
            }
            if i >= s.len() || !s[i].is_ascii_digit() {
                return None;
            }
            let mut exponent = 0.0f32;
            while i < s.len() && s[i].is_ascii_digit() {
                exponent *= 10.0;
                exponent += (s[i] - b'0') as f32;
                i += 1;
            }
            if neg {
                exponent = -exponent;
            }
            if exponent > f32::MAX_10_EXP as f32 {
                return None;
            }
            if exponent != 0.0 {
                number *= 10f64.powf(exponent as f64) as f32;
            }
        }
        if !number.is_finite() {
            return None;
        }
        self.i = i;
        self.skip_spaces_or_comma();
        Some(number)
    }
    fn flag(&mut self) -> Option<bool> {
        let c = *self.s.get(self.i)?;
        let f = match c {
            b'0' => false,
            b'1' => true,
            _ => return None,
        };
        self.i += 1;
        self.skip_spaces_or_comma();
        Some(f)
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Cmd {
    Close,
    Move(bool),
    Line(bool),
    Horizontal(bool),
    Vertical(bool),
    Cubic(bool),
    SmoothCubic(bool),
    Quad(bool),
    SmoothQuad(bool),
    Arc(bool),
}

fn command(c: u8) -> Option<Cmd> {
    let rel = c.is_ascii_lowercase();
    Some(match c.to_ascii_lowercase() {
        b'z' => Cmd::Close,
        b'm' => Cmd::Move(rel),
        b'l' => Cmd::Line(rel),
        b'h' => Cmd::Horizontal(rel),
        b'v' => Cmd::Vertical(rel),
        b'c' => Cmd::Cubic(rel),
        b's' => Cmd::SmoothCubic(rel),
        b'q' => Cmd::Quad(rel),
        b't' => Cmd::SmoothQuad(rel),
        b'a' => Cmd::Arc(rel),
        _ => return None,
    })
}

/// Path data as Blink builds it: the segments before the first error.
pub(crate) fn parse_path(d: &str) -> SkPath {
    let mut src = Source { s: d.as_bytes(), i: 0 };
    src.skip_spaces();
    let mut path = SkPath::new();
    let mut previous: Option<Cmd> = None;
    let mut current = Pt::default();
    let mut subpath = Pt::default();
    let mut last_control = Pt::default();
    let mut last_command: Option<Cmd> = None;
    while src.i < src.s.len() {
        let look = src.s[src.i];
        let cmd = match previous {
            None => {
                let c = command(look);
                if !matches!(c, Some(Cmd::Move(_))) {
                    return path;
                }
                src.i += 1;
                c.unwrap()
            }
            Some(prev) => match command(look) {
                Some(c) => {
                    src.i += 1;
                    c
                }
                None => {
                    let number_start = look.is_ascii_digit() || matches!(look, b'+' | b'-' | b'.');
                    if !number_start || prev == Cmd::Close {
                        return path;
                    }
                    match prev {
                        Cmd::Move(rel) => Cmd::Line(rel),
                        p => p,
                    }
                }
            },
        };
        previous = Some(cmd);
        macro_rules! num {
            () => {
                match src.number() {
                    Some(v) => v,
                    None => return path,
                }
            };
        }
        macro_rules! pt {
            () => {{
                let x = num!();
                let y = num!();
                Pt::new(x, y)
            }};
        }
        let rel_pt = |rel: bool, p: Pt, current: Pt| if rel { current + p } else { p };
        match cmd {
            Cmd::Close => {
                src.skip_spaces();
                path.close();
                current = subpath;
            }
            Cmd::Move(rel) => {
                let p = rel_pt(rel, pt!(), current);
                path.move_to(p);
                subpath = p;
                current = p;
            }
            Cmd::Line(rel) => {
                let p = rel_pt(rel, pt!(), current);
                path.line_to(p);
                current = p;
            }
            Cmd::Horizontal(rel) => {
                let x = num!();
                let p = if rel { current + Pt::new(x, 0.0) } else { Pt::new(x, current.y) };
                path.line_to(p);
                current = p;
            }
            Cmd::Vertical(rel) => {
                let y = num!();
                let p = if rel { current + Pt::new(0.0, y) } else { Pt::new(current.x, y) };
                path.line_to(p);
                current = p;
            }
            Cmd::Cubic(rel) => {
                let c1 = pt!();
                let c2 = pt!();
                let p = pt!();
                let (c1, c2, p) = (rel_pt(rel, c1, current), rel_pt(rel, c2, current), rel_pt(rel, p, current));
                path.cubic_to(c1, c2, p);
                last_control = c2;
                current = p;
            }
            Cmd::SmoothCubic(rel) => {
                let c2 = pt!();
                let p = pt!();
                let (c2, p) = (rel_pt(rel, c2, current), rel_pt(rel, p, current));
                let compatible = matches!(last_command, Some(Cmd::Cubic(_) | Cmd::SmoothCubic(_)));
                let mut c1 = current;
                if compatible {
                    c1 = c1 + (current - last_control);
                }
                path.cubic_to(c1, c2, p);
                last_control = c2;
                current = p;
            }
            Cmd::Quad(rel) => {
                let c = pt!();
                let p = pt!();
                let (c, p) = (rel_pt(rel, c, current), rel_pt(rel, p, current));
                path.quad_to(c, p);
                last_control = c;
                current = p;
            }
            Cmd::SmoothQuad(rel) => {
                let p = rel_pt(rel, pt!(), current);
                let compatible = matches!(last_command, Some(Cmd::Quad(_) | Cmd::SmoothQuad(_)));
                let mut c = current;
                if compatible {
                    c = c + (current - last_control);
                }
                path.quad_to(c, p);
                last_control = c;
                current = p;
            }
            Cmd::Arc(rel) => {
                let rx = num!();
                let ry = num!();
                let angle = num!();
                let Some(large) = src.flag() else { return path };
                let Some(sweep) = src.flag() else { return path };
                let p = rel_pt(rel, pt!(), current);
                path.svg_arc_to(Pt::new(rx, ry), angle, large, sweep, p);
                current = p;
            }
        }
        last_command = Some(cmd);
    }
    path
}

/// `<rect>` geometry as Blink adds it: a rounded rect (`addRRect`, clockwise, start 0) or a
/// rect (`addRect`). `x`, `y`, `w`, `h`, `rx`, `ry` are the used values (float); radii already
/// resolved (auto / negative) but not yet clamped.
pub(crate) fn rect(x: f32, y: f32, w: f32, h: f32, rx: f32, ry: f32) -> SkPath {
    let mut p = SkPath::new();
    let r = (x, y, x + w, y + h);
    if rx > 0.0 || ry > 0.0 {
        let rx = rx.min(w * 0.5);
        let ry = ry.min(h * 0.5);
        p.add_rrect(r, rx, ry, Dir::Cw, 0);
    } else {
        p.add_rect(r, Dir::Cw, 0);
    }
    p
}

/// `<circle>` / `<ellipse>`: `drawOval` of the object bounding box (`SkPath::Oval`, start 1).
pub(crate) fn oval(cx: f32, cy: f32, rx: f32, ry: f32) -> SkPath {
    let mut p = SkPath::new();
    let x = cx - rx;
    let y = cy - ry;
    p.add_oval((x, y, x + rx * 2.0, y + ry * 2.0), Dir::Cw, 1);
    p
}
