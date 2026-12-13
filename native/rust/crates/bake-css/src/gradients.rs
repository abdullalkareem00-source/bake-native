//! `linear-gradient()` (port of `Values/Gradients.swift`).

use crate::text::{self, smax};
use crate::types::{Length, Rgba};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum GradientDirection {
    /// CSS angle in degrees: 0 points up, 90 right (clockwise).
    Angle(f64),
    /// `to <corner>`: x is -1 (left) or 1 (right), y is -1 (top) or 1 (bottom).
    Corner { x: i64, y: i64 },
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct GradientStop {
    pub color: Rgba,
    pub position: Option<Length>,
}

/// A computed `linear-gradient()` (CSS Images 3): direction plus color stops.
#[derive(Clone, Debug, PartialEq)]
pub struct LinearGradient {
    pub direction: GradientDirection,
    pub stops: Vec<GradientStop>,
}

impl LinearGradient {
    /// The angle for a `width` × `height` box, degrees.
    pub fn angle(&self, width: f64, height: f64) -> f64 {
        match self.direction {
            GradientDirection::Angle(a) => a,
            GradientDirection::Corner { x, y } => {
                let a = height.atan2(width) * 180.0 / std::f64::consts::PI; // "to top right"
                match (x, y) {
                    (1, -1) => a,
                    (1, 1) => 180.0 - a,
                    (-1, 1) => 180.0 + a,
                    _ => 360.0 - a,
                }
            }
        }
    }

    /// Length of the gradient line for the box at `angle` (degrees).
    pub fn line_length(width: f64, height: f64, angle: f64) -> f64 {
        let r = angle * std::f64::consts::PI / 180.0;
        (width * r.sin()).abs() + (height * r.cos()).abs()
    }

    /// Stops as (color, fraction of the line), monotonic, with missing positions filled in:
    /// first 0, last 1, runs between known positions spread evenly (CSS Images 3 §3.4.3).
    pub fn resolved_stops(&self, line_length: f64) -> Vec<(Rgba, f64)> {
        resolve_stops(&self.stops, line_length)
    }
}

/// [`LinearGradient::resolved_stops`] for any stop list (percentages of `line_length`).
pub fn resolve_stops(stops: &[GradientStop], line_length: f64) -> Vec<(Rgba, f64)> {
    {
        if stops.is_empty() {
            return Vec::new();
        }
        let mut pos: Vec<Option<f64>> = stops
            .iter()
            .map(|s| {
                s.position
                    .and_then(|p| p.resolve(Some(line_length)))
                    .map(|v| if line_length > 0.0 { v / line_length } else { 0.0 })
            })
            .collect();
        if pos[0].is_none() {
            pos[0] = Some(0.0);
        }
        let n = pos.len();
        if pos[n - 1].is_none() {
            let known: Vec<f64> = pos.iter().flatten().copied().collect();
            pos[n - 1] = Some(smax(1.0, text::array_max(&known).unwrap_or(1.0)));
        }
        let mut last = pos[0].unwrap();
        for p in pos.iter_mut() {
            if let Some(v) = *p {
                last = smax(last, v);
                *p = Some(last);
            }
        }
        let mut i = 0;
        while i < n {
            if pos[i].is_none() {
                let mut j = i;
                while pos[j].is_none() {
                    j += 1;
                }
                let a = pos[i - 1].unwrap();
                let b = pos[j].unwrap();
                for k in i..j {
                    pos[k] = Some(a + (b - a) * (k - i + 1) as f64 / (j - i + 1) as f64);
                }
                i = j;
            }
            i += 1;
        }
        stops.iter().zip(pos).map(|(s, p)| (s.color, p.unwrap())).collect()
    }
}

/// `radial-gradient()` ending shape.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RadialShape {
    Circle,
    Ellipse,
}

/// `radial-gradient()` size.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum RadialSize {
    ClosestSide,
    FarthestSide,
    ClosestCorner,
    FarthestCorner,
    /// Explicit radii (a circle has one: `y` equals `x`).
    Explicit(Length, Length),
}

/// A computed `radial-gradient()` (CSS Images 3 §3.2): shape, size, center and stops (stop
/// lengths are along the gradient ray, percentages of the horizontal radius).
#[derive(Clone, Debug, PartialEq)]
pub struct RadialGradient {
    pub shape: RadialShape,
    pub size: RadialSize,
    pub center: (Length, Length),
    pub stops: Vec<GradientStop>,
}

impl RadialGradient {
    /// Center and radii (px) in a `w` × `h` box.
    pub fn geometry(&self, w: f64, h: f64) -> (f64, f64, f64, f64) {
        let cx = self.center.0.resolve(Some(w)).unwrap_or(w / 2.0);
        let cy = self.center.1.resolve(Some(h)).unwrap_or(h / 2.0);
        let (l, r, t, b) = (cx.abs(), (w - cx).abs(), cy.abs(), (h - cy).abs());
        let corners = [(l, t), (r, t), (l, b), (r, b)];
        let dist = |c: &(f64, f64)| (c.0 * c.0 + c.1 * c.1).sqrt();
        let pick = |far: bool| {
            let mut best = corners[0];
            for c in &corners[1..] {
                if (dist(c) > dist(&best)) == far && dist(c) != dist(&best) {
                    best = *c;
                }
            }
            best
        };
        let (rx, ry) = match (self.shape, self.size) {
            (_, RadialSize::Explicit(x, y)) => {
                let rx = x.resolve(Some(w)).unwrap_or(0.0);
                let ry = if self.shape == RadialShape::Circle { rx } else { y.resolve(Some(h)).unwrap_or(0.0) };
                (rx, ry)
            }
            (RadialShape::Circle, RadialSize::ClosestSide) => {
                let v = l.min(r).min(t).min(b);
                (v, v)
            }
            (RadialShape::Circle, RadialSize::FarthestSide) => {
                let v = l.max(r).max(t).max(b);
                (v, v)
            }
            (RadialShape::Circle, RadialSize::ClosestCorner) => {
                let v = dist(&pick(false));
                (v, v)
            }
            (RadialShape::Circle, RadialSize::FarthestCorner) => {
                let v = dist(&pick(true));
                (v, v)
            }
            (RadialShape::Ellipse, RadialSize::ClosestSide) => (l.min(r), t.min(b)),
            (RadialShape::Ellipse, RadialSize::FarthestSide) => (l.max(r), t.max(b)),
            (RadialShape::Ellipse, s) => {
                // Through the corner, with the aspect ratio of the matching side size.
                let far = s == RadialSize::FarthestCorner;
                let (sx, sy) = if far { (l.max(r), t.max(b)) } else { (l.min(r), t.min(b)) };
                let (dx, dy) = pick(far);
                if sx == 0.0 || sy == 0.0 {
                    (0.0, 0.0)
                } else {
                    let k = sx / sy;
                    let rx = (dx * dx + dy * dy * k * k).sqrt();
                    (rx, rx / k)
                }
            }
        };
        (cx, cy, rx, ry)
    }

    pub fn resolved_stops(&self, ray: f64) -> Vec<(Rgba, f64)> {
        resolve_stops(&self.stops, ray)
    }
}

/// A computed `conic-gradient()` (CSS Images 4 §3.3): start angle, center and stops (positions
/// as percentages of a full turn).
#[derive(Clone, Debug, PartialEq)]
pub struct ConicGradient {
    /// `from <angle>`, degrees (0 = up, clockwise).
    pub from: f64,
    pub center: (Length, Length),
    pub stops: Vec<GradientStop>,
}

impl ConicGradient {
    pub fn center_px(&self, w: f64, h: f64) -> (f64, f64) {
        (self.center.0.resolve(Some(w)).unwrap_or(w / 2.0), self.center.1.resolve(Some(h)).unwrap_or(h / 2.0))
    }

    /// Stops as fractions of the turn.
    pub fn resolved_stops(&self) -> Vec<(Rgba, f64)> {
        resolve_stops(&self.stops, 100.0)
    }
}

/// `<position>` of one or two values (keywords, lengths, percentages): (x, y). Three / four
/// value forms (edge offsets) are not supported.
fn position(words: &[&str], length: &dyn Fn(&str) -> Option<Length>) -> Option<(Length, Length)> {
    let kw = |w: &str| -> Option<(char, f64)> {
        Some(match w {
            "left" => ('x', 0.0),
            "right" => ('x', 100.0),
            "top" => ('y', 0.0),
            "bottom" => ('y', 100.0),
            "center" => ('c', 50.0),
            _ => return None,
        })
    };
    match words {
        [a] => match kw(a) {
            Some(('y', v)) => Some((Length::Percent(50.0), Length::Percent(v))),
            Some((_, v)) => Some((Length::Percent(v), Length::Percent(50.0))),
            None => Some((length(a)?, Length::Percent(50.0))),
        },
        [a, b] => {
            let (ka, kb) = (kw(a), kw(b));
            // `top left` / `center left`: the vertical keyword first.
            if matches!(ka, Some(('y', _))) || matches!(kb, Some(('x', _))) {
                let x = match kb {
                    Some(('y', _)) => return None,
                    Some((_, v)) => Length::Percent(v),
                    None => return None,
                };
                let y = match ka {
                    Some(('x', _)) => return None,
                    Some((_, v)) => Length::Percent(v),
                    None => return None,
                };
                return Some((x, y));
            }
            let x = match ka {
                Some((_, v)) => Length::Percent(v),
                None => length(a)?,
            };
            let y = match kb {
                Some((_, v)) => Length::Percent(v),
                None => length(b)?,
            };
            Some((x, y))
        }
        _ => None,
    }
}

/// Color stops `<color> [<pos> [<pos>]]` (no color hints, no interpolation method).
fn stop_list(parts: &[String], pos: &dyn Fn(&str) -> Option<Length>, color: &dyn Fn(&str) -> Option<Rgba>) -> Option<Vec<GradientStop>> {
    if parts.len() < 2 {
        return None;
    }
    let mut stops = Vec::new();
    for p in parts {
        let tokens: Vec<String> = text::split_top_level(p, b' ').into_iter().filter(|t| !t.is_empty()).collect();
        let c = tokens.first().and_then(|t| color(t))?;
        if tokens.len() > 3 {
            return None;
        }
        if tokens.len() == 1 {
            stops.push(GradientStop { color: c, position: None });
            continue;
        }
        for t in &tokens[1..] {
            stops.push(GradientStop { color: c, position: Some(pos(t)?) });
        }
    }
    Some(stops)
}

/// `radial-gradient(...)`.
pub(crate) fn radial(
    raw: &str,
    length: &dyn Fn(&str) -> Option<Length>,
    color: &dyn Fn(&str) -> Option<Rgba>,
) -> Option<RadialGradient> {
    let (name, args) = text::function(text::trim(raw))?;
    if text::lower(&name) != "radial-gradient" {
        return None;
    }
    let mut parts: Vec<String> = text::split_top_level(args, b',').iter().map(|p| text::trim(p).to_owned()).collect();
    if parts.is_empty() {
        return None;
    }
    let mut shape: Option<RadialShape> = None;
    let mut size: Option<RadialSize> = None;
    let mut center = (Length::Percent(50.0), Length::Percent(50.0));
    // The first part is the configuration unless it starts with a color.
    let first = text::lower(&parts[0]);
    let first_words: Vec<&str> = text::split_spaces(&first);
    let is_config = first_words.first().is_some_and(|w| {
        matches!(*w, "circle" | "ellipse" | "closest-side" | "farthest-side" | "closest-corner" | "farthest-corner" | "at")
            || (color(w).is_none() && length(w).is_some())
    });
    if is_config {
        let at = first_words.iter().position(|w| *w == "at");
        let (head, tail) = match at {
            Some(i) => (&first_words[..i], Some(&first_words[i + 1..])),
            None => (&first_words[..], None),
        };
        let mut lens: Vec<Length> = Vec::new();
        for w in head {
            match *w {
                "circle" | "ellipse" if shape.is_none() => {
                    shape = Some(if *w == "circle" { RadialShape::Circle } else { RadialShape::Ellipse })
                }
                "closest-side" | "farthest-side" | "closest-corner" | "farthest-corner" if size.is_none() && lens.is_empty() => {
                    size = Some(match *w {
                        "closest-side" => RadialSize::ClosestSide,
                        "farthest-side" => RadialSize::FarthestSide,
                        "closest-corner" => RadialSize::ClosestCorner,
                        _ => RadialSize::FarthestCorner,
                    })
                }
                _ if size.is_none() => {
                    let l = length(w)?;
                    if matches!(l, Length::Px(v) if v < 0.0) {
                        return None;
                    }
                    lens.push(l);
                }
                _ => return None,
            }
        }
        match lens.len() {
            0 => {}
            1 => {
                // One length: a circle (percentages are not allowed for a circle).
                if shape == Some(RadialShape::Ellipse) || !matches!(lens[0], Length::Px(_)) {
                    return None;
                }
                shape = Some(RadialShape::Circle);
                size = Some(RadialSize::Explicit(lens[0], lens[0]));
            }
            2 => {
                if shape == Some(RadialShape::Circle) {
                    return None;
                }
                shape = Some(RadialShape::Ellipse);
                size = Some(RadialSize::Explicit(lens[0], lens[1]));
            }
            _ => return None,
        }
        if let Some(tail) = tail {
            center = position(tail, length)?;
        }
        parts.remove(0);
    }
    let stops = stop_list(&parts, length, color)?;
    Some(RadialGradient {
        shape: shape.unwrap_or(RadialShape::Ellipse),
        size: size.unwrap_or(RadialSize::FarthestCorner),
        center,
        stops,
    })
}

/// `conic-gradient(...)`.
pub(crate) fn conic(
    raw: &str,
    length: &dyn Fn(&str) -> Option<Length>,
    color: &dyn Fn(&str) -> Option<Rgba>,
) -> Option<ConicGradient> {
    let (name, args) = text::function(text::trim(raw))?;
    if text::lower(&name) != "conic-gradient" {
        return None;
    }
    let mut parts: Vec<String> = text::split_top_level(args, b',').iter().map(|p| text::trim(p).to_owned()).collect();
    if parts.is_empty() {
        return None;
    }
    let mut from = 0.0;
    let mut center = (Length::Percent(50.0), Length::Percent(50.0));
    let first = text::lower(&parts[0]);
    let words: Vec<&str> = text::split_spaces(&first);
    if matches!(words.first(), Some(&"from") | Some(&"at")) {
        let mut i = 0;
        if words[0] == "from" {
            from = angle(words.get(1)?)?;
            i = 2;
        }
        if i < words.len() {
            if words[i] != "at" {
                return None;
            }
            center = position(&words[i + 1..], length)?;
        }
        parts.remove(0);
    }
    // Stop positions: angles or percentages, as percentages of the turn.
    let pos = |t: &str| -> Option<Length> {
        if let Some(p) = t.strip_suffix('%') {
            return text::parse_double(p).map(Length::Percent);
        }
        angle(&text::lower(t)).map(|a| Length::Percent(a / 3.6))
    };
    let stops = stop_list(&parts, &pos, color)?;
    Some(ConicGradient { from, center, stops })
}

/// A computed `background-image` gradient of any supported kind.
#[derive(Clone, Debug, PartialEq)]
pub enum AnyGradient {
    Linear(LinearGradient),
    Radial(RadialGradient),
    Conic(ConicGradient),
}

/// One `linear-gradient()`, `radial-gradient()` or `conic-gradient()`.
pub(crate) fn any(
    raw: &str,
    length: &dyn Fn(&str) -> Option<Length>,
    color: &dyn Fn(&str) -> Option<Rgba>,
) -> Option<AnyGradient> {
    if let Some(g) = linear(raw, length, color) {
        return Some(AnyGradient::Linear(g));
    }
    if let Some(g) = radial(raw, length, color) {
        return Some(AnyGradient::Radial(g));
    }
    conic(raw, length, color).map(AnyGradient::Conic)
}

/// `linear-gradient(...)`, with `length` resolving a position token and `color` a color token.
pub(crate) fn linear(
    raw: &str,
    length: &dyn Fn(&str) -> Option<Length>,
    color: &dyn Fn(&str) -> Option<Rgba>,
) -> Option<LinearGradient> {
    let (name, args) = text::function(text::trim(raw))?;
    if text::lower(&name) != "linear-gradient" {
        return None;
    }
    let mut parts: Vec<String> = text::split_top_level(args, b',').iter().map(|p| text::trim(p).to_owned()).collect();
    if parts.is_empty() {
        return None;
    }
    let mut direction = GradientDirection::Angle(180.0);
    let first = text::lower(&parts[0]);
    if first.starts_with("to ") {
        let words: Vec<&str> = text::split_spaces(&first).into_iter().skip(1).collect();
        let (mut x, mut y) = (0i64, 0i64);
        for w in words {
            match w {
                "left" => {
                    if x != 0 {
                        return None;
                    }
                    x = -1;
                }
                "right" => {
                    if x != 0 {
                        return None;
                    }
                    x = 1;
                }
                "top" => {
                    if y != 0 {
                        return None;
                    }
                    y = -1;
                }
                "bottom" => {
                    if y != 0 {
                        return None;
                    }
                    y = 1;
                }
                _ => return None,
            }
        }
        direction = match (x, y) {
            (0, -1) => GradientDirection::Angle(0.0),
            (1, 0) => GradientDirection::Angle(90.0),
            (0, 1) => GradientDirection::Angle(180.0),
            (-1, 0) => GradientDirection::Angle(270.0),
            (0, 0) => return None,
            _ => GradientDirection::Corner { x, y },
        };
        parts.remove(0);
    } else if let Some(a) = angle(&first) {
        direction = GradientDirection::Angle(a);
        parts.remove(0);
    }
    if parts.len() < 2 {
        return None;
    }
    let mut stops: Vec<GradientStop> = Vec::new();
    for p in &parts {
        // `<color> [<pos> [<pos>]]`: the color may contain spaces only inside parentheses.
        let tokens: Vec<String> = text::split_top_level(p, b' ').into_iter().filter(|t| !t.is_empty()).collect();
        let c = tokens.first().and_then(|t| color(t))?;
        if tokens.len() > 3 {
            return None;
        }
        if tokens.len() == 1 {
            stops.push(GradientStop { color: c, position: None });
            continue;
        }
        for t in &tokens[1..] {
            let l = length(t)?;
            stops.push(GradientStop { color: c, position: Some(l) });
        }
    }
    Some(LinearGradient { direction, stops })
}

pub(crate) fn angle(t: &str) -> Option<f64> {
    for (unit, k) in [("deg", 1.0), ("grad", 0.9), ("rad", 180.0 / std::f64::consts::PI), ("turn", 360.0)] {
        if let Some(n) = t.strip_suffix(unit) {
            return text::parse_double(n).map(|v| v * k);
        }
    }
    if t == "0" { Some(0.0) } else { None }
}
