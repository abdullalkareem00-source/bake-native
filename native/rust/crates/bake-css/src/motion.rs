//! Transforms, transitions and keyframe animations (port of `Values/Motion.swift`).

use crate::effects::{CssFilterOp, CssShadow};
use crate::gradients;
use crate::properties::Prop;
use crate::text::{self, parse_double, parse_int};
use crate::types::{Length, Rgba};

/// CSS easing (`transition-timing-function`, `animation-timing-function`).
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum TimingFunction {
    Linear,
    Cubic(f64, f64, f64, f64),
    Steps { count: i64, start: bool },
}

impl TimingFunction {
    pub const EASE: TimingFunction = TimingFunction::Cubic(0.25, 0.1, 0.25, 1.0);

    /// The eased progress at input progress `u` (0...1), as Chromium's `gfx::CubicBezier` and
    /// `StepsTimingFunction` evaluate it (Newton steps, bisection when they do not converge).
    pub fn at(self, u: f64) -> f64 {
        match self {
            TimingFunction::Linear => u,
            TimingFunction::Steps { count, start } => {
                let n = count.max(1) as f64;
                let mut k = (u * n).floor() + if start { 1.0 } else { 0.0 };
                if u >= 0.0 && k < 0.0 {
                    k = 0.0;
                }
                k.min(n) / n
            }
            TimingFunction::Cubic(x1, y1, x2, y2) => {
                if u <= 0.0 || u >= 1.0 {
                    return u.clamp(0.0, 1.0);
                }
                let bez = |s: f64, p1: f64, p2: f64| {
                    let i = 1.0 - s;
                    3.0 * i * i * s * p1 + 3.0 * i * s * s * p2 + s * s * s
                };
                let mut s = u;
                for _ in 0..8 {
                    let x = bez(s, x1, x2) - u;
                    let d = 3.0 * (1.0 - s) * (1.0 - s) * x1 + 6.0 * (1.0 - s) * s * (x2 - x1) + 3.0 * s * s * (1.0 - x2);
                    if x.abs() < 1e-7 || d.abs() < 1e-7 {
                        break;
                    }
                    s -= x / d;
                }
                if !(0.0..=1.0).contains(&s) || (bez(s, x1, x2) - u).abs() > 1e-6 {
                    let (mut lo, mut hi) = (0.0, 1.0);
                    s = u;
                    for _ in 0..40 {
                        if bez(s, x1, x2) < u {
                            lo = s;
                        } else {
                            hi = s;
                        }
                        s = (lo + hi) / 2.0;
                    }
                }
                bez(s, y1, y2)
            }
        }
    }

    pub(crate) fn parse(raw: &str) -> Option<TimingFunction> {
        let t = text::lower(text::trim(raw));
        match t.as_str() {
            "linear" => return Some(TimingFunction::Linear),
            "ease" => return Some(Self::EASE),
            "ease-in" => return Some(TimingFunction::Cubic(0.42, 0.0, 1.0, 1.0)),
            "ease-out" => return Some(TimingFunction::Cubic(0.0, 0.0, 0.58, 1.0)),
            "ease-in-out" => return Some(TimingFunction::Cubic(0.42, 0.0, 0.58, 1.0)),
            "step-start" => return Some(TimingFunction::Steps { count: 1, start: true }),
            "step-end" => return Some(TimingFunction::Steps { count: 1, start: false }),
            _ => {}
        }
        let (name, args) = text::function(&t)?;
        let parts: Vec<String> = text::split_top_level(args, b',').iter().map(|p| text::trim(p).to_owned()).collect();
        match name.as_str() {
            "cubic-bezier" => {
                let v: Vec<f64> = parts.iter().filter_map(|p| parse_double(p)).collect();
                if !(v.len() == 4 && (0.0..=1.0).contains(&v[0]) && (0.0..=1.0).contains(&v[2])) {
                    return None;
                }
                Some(TimingFunction::Cubic(v[0], v[1], v[2], v[3]))
            }
            "steps" => {
                let n = parts.first().and_then(|p| parse_int(p))?;
                if !(n > 0 && parts.len() <= 2) {
                    return None;
                }
                let pos = if parts.len() == 2 { parts[1].as_str() } else { "end" };
                if !["start", "end", "jump-start", "jump-end"].contains(&pos) {
                    return None;
                }
                Some(TimingFunction::Steps { count: n, start: pos.ends_with("start") })
            }
            _ => None,
        }
    }
}

/// One `transform` function. Lengths stay lengths: percentages are of the element's own box.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum TransformOp {
    Translate(Length, Length),
    Scale(f64, f64),
    /// Degrees, clockwise.
    Rotate(f64),
}

/// A `transition` entry: one property. The hosts run opacity, transform and background-color
/// (Core Animation, the compositor); the core interpolates the paint properties of
/// [`CORE_TRANSITIONABLE`] and sends the values frame by frame.
#[derive(Clone, Debug, PartialEq)]
pub struct TransitionSpec {
    /// A property name (lowercase) or "all".
    pub property: String,
    /// Milliseconds.
    pub duration: f64,
    pub delay: f64,
    pub timing: TimingFunction,
}

/// One keyframe of a resolved `@keyframes` (values computed for the element).
#[derive(Clone, Debug, PartialEq, Default)]
pub struct KeyframeValues {
    pub offset: f64,
    pub opacity: Option<f64>,
    pub transform: Option<Vec<TransformOp>>,
    pub background_color: Option<Rgba>,
    /// Paint properties the core samples (not sent to the hosts' `Motion` record).
    pub color: Option<Rgba>,
    /// top, right, bottom, left
    pub border_color: Option<[Option<Rgba>; 4]>,
    pub outline_color: Option<Rgba>,
    pub box_shadow: Option<Vec<CssShadow>>,
    pub filter: Option<Vec<CssFilterOp>>,
    /// `height` (a layout property: the core samples it before layout, `LayoutMotion`).
    pub height: Option<Length>,
    /// `animation-timing-function` inside the keyframe: easing to the next one.
    pub timing: Option<TimingFunction>,
}

/// An `animation` entry with its keyframes resolved for the element.
#[derive(Clone, Debug, PartialEq)]
pub struct AnimationSpec {
    pub name: String,
    pub duration: f64,
    pub delay: f64,
    pub timing: TimingFunction,
    /// Iteration count; -1 for `infinite`.
    pub iterations: f64,
    /// "normal", "reverse", "alternate", "alternate-reverse".
    pub direction: String,
    /// "none", "forwards", "backwards", "both".
    pub fill: String,
    pub frames: Vec<KeyframeValues>,
}

/// Properties the native hosts animate (Core Animation layer properties, the compositor).
/// `translate`, `rotate` and `scale` run as part of the composed `transform` list.
pub const HOST_ANIMATABLE: [&str; 6] = ["opacity", "transform", "background-color", "translate", "rotate", "scale"];

/// Layout properties the core samples before it lays out (a frame relays out the animated
/// element's ancestors and the siblings it moves).
pub const CORE_LAYOUT_ANIMATABLE: [&str; 1] = ["height"];

/// Paint properties the core interpolates and sends frame by frame (no layout).
pub const CORE_TRANSITIONABLE: [&str; 9] = [
    "color",
    "border-color",
    "border-top-color",
    "border-right-color",
    "border-bottom-color",
    "border-left-color",
    "outline-color",
    "box-shadow",
    "filter",
];

/// `transition-property` names native accepts without animating them, because Chromium does not
/// animate them either or native never draws them:
/// - `display`, `content-visibility`, `overlay`, `pointer-events`: discrete, and Chromium only
///   transitions discrete properties with `transition-behavior: allow-discrete`;
/// - `text-decoration-color`: native draws decorations in `currentColor`, which animates with
///   `color`;
/// - `fill`, `stroke`: native SVG paints come from attributes and `currentColor` (the `<svg>`
///   view's `color`, which animates); an HTML element's `fill` / `stroke` draw nothing;
/// - `backdrop-filter` and its prefix: native does not accept the property itself.
///
/// Custom properties (`--*`) are accepted too: an unregistered custom property does not
/// interpolate in Chromium.
pub const NO_OP_TRANSITION: [&str; 9] = [
    "display",
    "content-visibility",
    "overlay",
    "pointer-events",
    "text-decoration-color",
    "fill",
    "stroke",
    "backdrop-filter",
    "-webkit-backdrop-filter",
];

/// Whether native accepts a transition of `p` (lowercase): animated (host or core), a no-op as
/// in Chromium ([`NO_OP_TRANSITION`], custom properties), `all` or `none`.
pub fn transition_accepted(p: &str) -> bool {
    HOST_ANIMATABLE.contains(&p)
        || CORE_TRANSITIONABLE.contains(&p)
        || CORE_LAYOUT_ANIMATABLE.contains(&p)
        || NO_OP_TRANSITION.contains(&p)
        || p.starts_with("--")
        || p == "all"
        || p == "none"
}

/// Whether native animates `p` (lowercase) in `@keyframes`.
pub fn keyframes_accepted(p: &str) -> bool {
    HOST_ANIMATABLE.contains(&p)
        || CORE_TRANSITIONABLE.contains(&p)
        || CORE_LAYOUT_ANIMATABLE.contains(&p)
        || matches!(p, "-webkit-transform" | "animation-timing-function")
}

pub(crate) fn list(raw: &str) -> Vec<String> {
    text::split_top_level(raw, b',').into_iter().map(|p| text::trim(&p).to_owned()).filter(|p| !p.is_empty()).collect()
}

/// `1.5s` / `200ms` → milliseconds.
pub(crate) fn time(raw: &str) -> Option<f64> {
    let t = text::lower(text::trim(raw));
    if let Some(n) = t.strip_suffix("ms") {
        return parse_double(n);
    }
    if let Some(n) = t.strip_suffix('s') {
        return parse_double(n).map(|v| v * 1000.0);
    }
    if t == "0" { Some(0.0) } else { None }
}

/// `none` → []; None when not a supported transform list.
pub(crate) fn transform(raw: &str, length: &dyn Fn(&str) -> Option<Length>) -> Option<Vec<TransformOp>> {
    let t = text::trim(raw);
    match transform_plain(t, length) {
        Some(answer) => answer,
        None => transform_split(t, length),
    }
}

/// Any trimmed value: split into components, functions and arguments as every other value is.
fn transform_split(t: &str, length: &dyn Fn(&str) -> Option<Length>) -> Option<Vec<TransformOp>> {
    if text::lower(t) == "none" {
        return Some(Vec::new());
    }
    let mut ops = Vec::new();
    for raw_comp in text::components(t) {
        // Minified CSS (e.g. LightningCSS / tw-animate-css) omits spaces between adjacent
        // transform functions: `translate3d(...)scale3d(...)rotate(...)`.
        let mut start = 0usize;
        let bytes = raw_comp.as_bytes();
        let mut depth = 0i32;
        let mut i = 0usize;
        let mut pieces: Vec<&str> = Vec::new();
        while i < bytes.len() {
            match bytes[i] {
                b'(' => depth += 1,
                b')' => {
                    depth = (depth - 1).max(0);
                    if depth == 0 {
                        pieces.push(&raw_comp[start..=i]);
                        start = i + 1;
                    }
                }
                _ => {}
            }
            i += 1;
        }
        if start < bytes.len() {
            pieces.push(&raw_comp[start..]);
        }
        for f in pieces {
            let (name, args) = text::function(f)?;
            let a: Vec<String> = text::split_top_level(args, b',').iter().map(|p| text::trim(p).to_owned()).collect();
            transform_function(&name, &a, length, &mut ops)?;
        }
    }
    Some(ops)
}

/// [`transform_split`] for a list written the plain way, read in place: functions `name(args)`
/// with single spaces or more between them, and inside the parentheses nothing but letters,
/// digits, `.`, `+`, `-`, `%`, `_`, `,` and spaces, at most three arguments. A view moved by its
/// inline transform gets such a value on every frame, and splitting it into strings cost more
/// than the rest of its restyle. The outer `None`: not written that way (nesting such as
/// `calc()`, quotes, escapes, comments, other white space, `none`); [`transform_split`] answers.
/// The pieces are the ones it would cut: a component ends at a space outside parentheses, its
/// name runs to the first `(`, its arguments are the text between the commas, trimmed.
fn transform_plain(t: &str, length: &dyn Fn(&str) -> Option<Length>) -> Option<Option<Vec<TransformOp>>> {
    const NAME_MAX: usize = 16;
    let b = t.as_bytes();
    let mut ops = Vec::new();
    let mut i = 0;
    loop {
        let start = i;
        while i < b.len() && (b[i].is_ascii_alphanumeric() || b[i] == b'-' || b[i] == b'_') {
            i += 1;
        }
        if i == start || i - start > NAME_MAX || i == b.len() || b[i] != b'(' {
            return None;
        }
        let mut lowered = [0u8; NAME_MAX];
        for (to, from) in lowered.iter_mut().zip(&b[start..i]) {
            *to = from.to_ascii_lowercase();
        }
        let name = std::str::from_utf8(&lowered[..i - start]).ok()?;
        i += 1;
        let mut a = [""; 3];
        let mut n = 0;
        let mut piece = i;
        loop {
            match b.get(i)? {
                b')' => break,
                b',' => {
                    if n == 2 {
                        return None;
                    }
                    a[n] = text::trim(&t[piece..i]);
                    n += 1;
                    piece = i + 1;
                }
                c if c.is_ascii_alphanumeric() || matches!(c, b'.' | b'+' | b'-' | b'%' | b'_' | b' ') => {}
                _ => return None,
            }
            i += 1;
        }
        a[n] = text::trim(&t[piece..i]);
        n += 1;
        i += 1;
        // The component ends here: at the end of the value or at a space.
        if i < b.len() && b[i] != b' ' {
            return None;
        }
        if transform_function(name, &a[..n], length, &mut ops).is_none() {
            return Some(None);
        }
        while i < b.len() && b[i] == b' ' {
            i += 1;
        }
        if i == b.len() {
            return Some(Some(ops));
        }
    }
}

/// One function of a transform list, by its lowercased name and trimmed arguments.
fn transform_function<S: AsRef<str>>(name: &str, a: &[S], length: &dyn Fn(&str) -> Option<Length>, ops: &mut Vec<TransformOp>) -> Option<()> {
    match name {
        "translate" => {
            if !(1..=2).contains(&a.len()) {
                return None;
            }
            let x = length(a[0].as_ref())?;
            let y = if a.len() == 2 { length(a[1].as_ref()) } else { Some(Length::Px(0.0)) };
            ops.push(TransformOp::Translate(x, y?));
        }
        "translatex" => {
            if a.len() != 1 {
                return None;
            }
            ops.push(TransformOp::Translate(length(a[0].as_ref())?, Length::Px(0.0)));
        }
        "translatey" => {
            if a.len() != 1 {
                return None;
            }
            ops.push(TransformOp::Translate(Length::Px(0.0), length(a[0].as_ref())?));
        }
        "scale" => {
            if !(1..=2).contains(&a.len()) {
                return None;
            }
            let x = number(a[0].as_ref())?;
            let y = if a.len() == 2 { number(a[1].as_ref()) } else { Some(x) };
            ops.push(TransformOp::Scale(x, y?));
        }
        "scalex" => {
            if a.len() != 1 {
                return None;
            }
            ops.push(TransformOp::Scale(number(a[0].as_ref())?, 1.0));
        }
        "scaley" => {
            if a.len() != 1 {
                return None;
            }
            ops.push(TransformOp::Scale(1.0, number(a[0].as_ref())?));
        }
        // Without `perspective` a translation along z and a z scale do not change what a
        // flat box shows (Chromium flattens it): the 3D forms keep their x / y parts.
        "translate3d" => {
            if a.len() != 3 {
                return None;
            }
            length(a[2].as_ref())?;
            ops.push(TransformOp::Translate(length(a[0].as_ref())?, length(a[1].as_ref())?));
        }
        "translatez" => {
            if a.len() != 1 {
                return None;
            }
            length(a[0].as_ref())?;
        }
        "scale3d" => {
            if a.len() != 3 {
                return None;
            }
            number(a[2].as_ref())?;
            ops.push(TransformOp::Scale(number(a[0].as_ref())?, number(a[1].as_ref())?));
        }
        "scalez" => {
            if a.len() != 1 {
                return None;
            }
            number(a[0].as_ref())?;
        }
        "rotate" | "rotatez" => {
            if a.len() != 1 {
                return None;
            }
            ops.push(TransformOp::Rotate(gradients::angle(&text::lower(a[0].as_ref()))?));
        }
        _ => return None,
    }
    Some(())
}

/// The individual transform properties `translate`, `rotate` and `scale` (CSS Transforms 2).
/// `None` is `none`. They apply before `transform`, about the same origin (the box center):
/// M = translate · rotate · scale · transform.
#[derive(Clone, Copy, Debug, PartialEq, Default)]
pub struct IndividualTransforms {
    pub translate: Option<(Length, Length)>,
    /// Degrees, clockwise (about z: native boxes are flat).
    pub rotate: Option<f64>,
    pub scale: Option<(f64, f64)>,
}

impl IndividualTransforms {
    pub fn is_none(&self) -> bool {
        self.translate.is_none() && self.rotate.is_none() && self.scale.is_none()
    }

    /// The three functions they put before the `transform` list. Every slot is present (the
    /// identity where the property is `none`), so two composed lists interpolate slot by slot
    /// as Chromium interpolates each property on its own.
    pub fn prefix(&self) -> [TransformOp; 3] {
        [
            {
                let (x, y) = self.translate.unwrap_or((Length::Px(0.0), Length::Px(0.0)));
                TransformOp::Translate(x, y)
            },
            TransformOp::Rotate(self.rotate.unwrap_or(0.0)),
            {
                let (x, y) = self.scale.unwrap_or((1.0, 1.0));
                TransformOp::Scale(x, y)
            },
        ]
    }
}

/// The function list the hosts draw for `own` (the `transform` property) and the individual
/// properties: `own` alone when they are all `none` and `force` is false, else the three slots
/// ([`IndividualTransforms::prefix`]) then `own`.
pub fn compose(ind: &IndividualTransforms, own: &[TransformOp], force: bool) -> Vec<TransformOp> {
    if ind.is_none() && !force {
        return own.to_vec();
    }
    let mut out = ind.prefix().to_vec();
    out.extend_from_slice(own);
    out
}

/// The `transform` part of a composed list (what [`compose`] put after the slots).
pub fn own_part<'a>(ind: &IndividualTransforms, composed: &'a [TransformOp]) -> &'a [TransformOp] {
    if ind.is_none() { composed } else { composed.get(3..).unwrap_or(&[]) }
}

/// `translate: none | <length-percentage> [<length-percentage> <length>?]?`. Outer `None`:
/// invalid. A z length is accepted and dropped (without `perspective` it does not show).
pub(crate) fn translate_property(raw: &str, length: &dyn Fn(&str) -> Option<Length>) -> Option<Option<(Length, Length)>> {
    let t = text::trim(raw);
    if text::lower(t) == "none" {
        return Some(None);
    }
    let parts = text::components(t);
    if !(1..=3).contains(&parts.len()) {
        return None;
    }
    let x = length(&parts[0])?;
    let y = if parts.len() >= 2 { length(&parts[1])? } else { Length::Px(0.0) };
    if parts.len() == 3 {
        // The z component takes no percentage.
        if parts[2].contains('%') {
            return None;
        }
        length(&parts[2])?;
    }
    Some(Some((x, y)))
}

/// `rotate: none | <angle> | z <angle> | 0 0 <n> <angle>` (n > 0). Outer `None`: invalid, or
/// an axis other than z (a 3D rotation native does not draw).
pub(crate) fn rotate_property(raw: &str) -> Option<Option<f64>> {
    let t = text::lower(text::trim(raw));
    if t == "none" {
        return Some(None);
    }
    let parts = text::components(&t);
    let angle = |s: &str| gradients::angle(s);
    match parts.len() {
        1 => angle(&parts[0]).map(Some),
        2 => {
            // `z <angle>` or `<angle> z`.
            let (a, b) = (parts[0].as_str(), parts[1].as_str());
            if a == "z" {
                angle(b).map(Some)
            } else if b == "z" {
                angle(a).map(Some)
            } else {
                None
            }
        }
        4 => {
            let v: Vec<f64> = parts[..3].iter().filter_map(|p| parse_double(p)).collect();
            if v.len() == 3 && v[0] == 0.0 && v[1] == 0.0 && v[2] > 0.0 { angle(&parts[3]).map(Some) } else { None }
        }
        _ => None,
    }
}

/// `scale: none | [<number> | <percentage>]{1,3}`. Outer `None`: invalid. A z factor is
/// accepted and dropped (a flat box shows no z scale).
pub(crate) fn scale_property(raw: &str) -> Option<Option<(f64, f64)>> {
    let t = text::lower(text::trim(raw));
    if t == "none" {
        return Some(None);
    }
    let parts = text::components(&t);
    if !(1..=3).contains(&parts.len()) {
        return None;
    }
    let v: Vec<f64> = parts.iter().filter_map(|p| number(p)).collect();
    if v.len() != parts.len() {
        return None;
    }
    Some(Some((v[0], if v.len() >= 2 { v[1] } else { v[0] })))
}

pub(crate) fn number(s: &str) -> Option<f64> {
    let t = text::trim(s);
    if let Some(n) = t.strip_suffix('%') {
        return parse_double(n).map(|v| v / 100.0);
    }
    parse_double(t)
}

// MARK: shorthands

/// `transition: <property> <duration> <timing> <delay>, ...` → the four longhands (comma lists).
pub(crate) fn expand_transition(value: &str) -> Option<Vec<(Prop, String)>> {
    let (mut props, mut durs, mut tims, mut dels) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
    for item in list(value) {
        let mut prop = "all".to_owned();
        let mut times: Vec<String> = Vec::new();
        let mut timing = "ease".to_owned();
        for tok in text::components(&item) {
            if time(&tok).is_some() {
                times.push(tok);
            } else if TimingFunction::parse(&tok).is_some() {
                timing = tok;
            } else {
                prop = text::lower(&tok);
            }
        }
        if times.len() > 2 {
            return None;
        }
        props.push(prop);
        tims.push(timing);
        durs.push(times.first().cloned().unwrap_or_else(|| "0s".to_owned()));
        dels.push(if times.len() > 1 { times[1].clone() } else { "0s".to_owned() });
    }
    if props.is_empty() {
        return None;
    }
    Some(vec![
        (Prop::TransitionProperty, props.join(", ")),
        (Prop::TransitionDuration, durs.join(", ")),
        (Prop::TransitionTimingFunction, tims.join(", ")),
        (Prop::TransitionDelay, dels.join(", ")),
    ])
}

pub(crate) const DIRECTIONS: [&str; 4] = ["normal", "reverse", "alternate", "alternate-reverse"];
pub(crate) const FILLS: [&str; 4] = ["none", "forwards", "backwards", "both"];

/// `animation: <name> <duration> <timing> <delay> <count> <direction> <fill>, ...` → longhands.
pub(crate) fn expand_animation(value: &str) -> Option<Vec<(Prop, String)>> {
    let (mut names, mut durs, mut tims, mut dels) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
    let (mut counts, mut dirs, mut fills_out) = (Vec::new(), Vec::new(), Vec::new());
    for item in list(value) {
        let mut name = "none".to_owned();
        let mut times: Vec<String> = Vec::new();
        let mut timing = "ease".to_owned();
        let mut count = "1".to_owned();
        let mut dir = "normal".to_owned();
        let mut fill = "none".to_owned();
        for tok in text::components(&item) {
            let l = text::lower(&tok);
            if time(&tok).is_some() {
                times.push(tok);
            } else if TimingFunction::parse(&tok).is_some() {
                timing = tok;
            } else if l == "infinite" || parse_double(&l).is_some() {
                count = l;
            } else if DIRECTIONS.contains(&l.as_str()) {
                dir = l;
            } else if FILLS.contains(&l.as_str()) && (l != "none" || name != "none") {
                fill = l;
            } else if l == "running" || l == "paused" {
                continue;
            } else {
                name = tok;
            }
        }
        if times.len() > 2 {
            return None;
        }
        names.push(name);
        tims.push(timing);
        counts.push(count);
        dirs.push(dir);
        fills_out.push(fill);
        durs.push(times.first().cloned().unwrap_or_else(|| "0s".to_owned()));
        dels.push(if times.len() > 1 { times[1].clone() } else { "0s".to_owned() });
    }
    if names.is_empty() {
        return None;
    }
    Some(vec![
        (Prop::AnimationName, names.join(", ")),
        (Prop::AnimationDuration, durs.join(", ")),
        (Prop::AnimationTimingFunction, tims.join(", ")),
        (Prop::AnimationDelay, dels.join(", ")),
        (Prop::AnimationIterationCount, counts.join(", ")),
        (Prop::AnimationDirection, dirs.join(", ")),
        (Prop::AnimationFillMode, fills_out.join(", ")),
    ])
}

/// Validates a longhand's comma list (all entries must parse).
pub(crate) fn valid_list(p: Prop, value: &str) -> bool {
    let items = list(value);
    if items.is_empty() {
        return false;
    }
    items.iter().all(|v| {
        let l = text::lower(v);
        match p {
            Prop::TransitionProperty => !v.contains(' '),
            Prop::TransitionDuration | Prop::TransitionDelay | Prop::AnimationDuration | Prop::AnimationDelay => {
                time(v).is_some()
            }
            Prop::TransitionTimingFunction | Prop::AnimationTimingFunction => TimingFunction::parse(v).is_some(),
            Prop::AnimationName => !v.contains(' '),
            Prop::AnimationIterationCount => l == "infinite" || parse_double(&l).map(|x| x >= 0.0) == Some(true),
            Prop::AnimationDirection => DIRECTIONS.contains(&l.as_str()),
            Prop::AnimationFillMode => FILLS.contains(&l.as_str()),
            _ => false,
        }
    })
}

pub(crate) fn at<T>(xs: &[T], i: usize) -> Option<&T> {
    if xs.is_empty() { None } else { Some(&xs[i % xs.len()]) }
}

/// A parsed `@keyframes` rule: blocks of declarations at offsets (0...1).
#[derive(Clone, Debug)]
pub(crate) struct KeyframesRule {
    pub name: String,
    pub blocks: Vec<(Vec<f64>, Vec<(String, String)>)>,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lengths::{self, LenCtx};

    fn length(t: &str) -> Option<Length> {
        let ctx = LenCtx { em: 20.0, rem: 16.0, vw: 390.0, vh: 844.0 };
        lengths::lin(t).map(|l| ctx.length_lin(&l))
    }

    /// What a frame loop writes is read in place, and gives what splitting it gives.
    #[test]
    fn a_plain_list_is_read_in_place() {
        for t in [
            "translate(12.5px, -3px)",
            "translate(0px, 0px)",
            "translate(101.30000000000001px, 1e-7px) rotate(45deg) scale(0.6)",
            "TRANSLATE(1px,2px)   Rotate(3DEG)",
            "translate( 2em , 1rem ) rotate(0.25turn)",
            "translateX(10vw) translateY(5vh) rotate(-30deg)",
            "translate3d(1px, 2px, 3px) scale3d(2, 3, 1) translateZ(4px) scaleZ(2)",
            "scale(1.5, 0.5) scaleX(-0) scaleY(+2) scale(50%)",
            "translate(10%, 5PX) rotateZ(1rad) rotate(100grad) rotate(0)",
            "translate(5px)",
            // Not a transform list, and still plain: the answer (None) without splitting.
            "translate()",
            "translate(1px, 2px, 3px)",
            "translate(1px 2px)",
            "translate(,1px)",
            "translate(1px,)",
            "translate(1, 2)",
            "scale(1px)",
            "rotate(45)",
            "skew(3deg)",
            "bogus(3px) rotate(1deg)",
            "rotate(1deg) bogus(3px)",
            "translate(1px, 2px) rotate(",
        ] {
            let plain = transform_plain(t, &length);
            let split = transform_split(t, &length);
            if t.ends_with('(') {
                assert_eq!(plain, None, "{t}");
            } else {
                assert_eq!(plain, Some(split.clone()), "{t}");
            }
            assert_eq!(transform(t, &length), split, "{t}");
        }
    }

    /// Anything else is left to the splitter, whose answer `transform` gives.
    #[test]
    fn other_values_are_split() {
        for t in [
            "none",
            "NONE",
            "",
            "translate(calc(1px + 2px), 3px)",
            "translate(1px, 2px)rotate(3deg)",
            "translate(1px, 2px) ,rotate(3deg)",
            "translate(1px, 2px), rotate(3deg)",
            "translate(1px,\t2px)",
            "translate(1px, 2px)\nrotate(3deg)",
            "translate (1px, 2px)",
            "translate(1px, 2px) / rotate(3deg)",
            "translate(1px, 2px) rotate(3deg) x",
            "translate(1px, 2px))",
            "translate((1px), 2px)",
            "translate(1px, 2px) rotate[3deg]",
            "translate(\"1px\", 2px)",
            "translate(1px\\, 2px)",
            "translate(1px, 2px) /* later */ rotate(3deg)",
            "tränslate(1px, 2px)",
            "translate(1px, 2px) rotate(3°)",
            "matrix(1, 0, 0, 1, 10, 20)",
            "averyveryverylongfunctionname(1px)",
            "translate(1px, 2px",
            "rotate(1deg) translate",
        ] {
            assert_eq!(transform_plain(t, &length), None, "{t:?} was read in place");
            assert_eq!(transform(t, &length), transform_split(text::trim(t), &length), "{t:?}");
        }
    }

    /// Every arrangement of a few functions, arguments, spacings and letter cases: the same
    /// answer either way, whichever reads it.
    #[test]
    fn both_readers_agree() {
        let names = ["translate", "translateX", "TRANSLATEY", "scale", "scaleX", "rotate", "RotateZ", "translate3d", "skewX", ""];
        let args = ["1px", "-2.5px", "+3e1px", ".5em", "45deg", "0.25turn", "2", "50%", "0", "", "x", "1px 2px", "calc(1px)", "1 px"];
        let seps = [",", ", ", " , ", " "];
        let gaps = [" ", "  ", "", ", ", "\t"];
        let mut checked = 0;
        let mut in_place = 0;
        for (i, name) in names.iter().enumerate() {
            for (j, a) in args.iter().enumerate() {
                for (k, b) in args.iter().enumerate() {
                    let sep = seps[(i + j + k) % seps.len()];
                    let one = format!("{name}({a})");
                    let two = format!("{name}({a}{sep}{b})");
                    let three = format!("{name}({a}{sep}{b}{sep}{a})");
                    let gap = gaps[(i * 3 + j + k) % gaps.len()];
                    let list = format!("{two}{gap}{}({b})", names[(i + k) % names.len()]);
                    for t in [one, two, three, list] {
                        let t = text::trim(&t);
                        let split = transform_split(t, &length);
                        if let Some(plain) = transform_plain(t, &length) {
                            assert_eq!(plain, split, "{t:?}");
                            in_place += 1;
                        }
                        assert_eq!(transform(t, &length), split, "{t:?}");
                        checked += 1;
                    }
                }
            }
        }
        assert!(checked > 7000 && in_place > checked / 3, "{in_place} of {checked} read in place");
    }
}
