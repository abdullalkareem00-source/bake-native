//! Specified lengths, `calc()` and friends (port of `Values/Lengths.swift`).

use crate::text::{self, array_max, array_min, is_ws, smax, smin};
use crate::types::Length;

/// A specified length as a linear combination of units (the result of parsing `calc()` too).
#[derive(Clone, Copy, Debug, PartialEq, Default)]
pub(crate) struct Lin {
    pub px: f64,
    pub pct: f64,
    pub em: f64,
    pub rem: f64,
    pub vw: f64,
    pub vh: f64,
    pub vmin: f64,
    pub vmax: f64,
    pub has_pct: bool,
}

impl Lin {
    pub fn px(v: f64) -> Lin {
        Lin { px: v, ..Lin::default() }
    }

    pub fn is_zero(&self) -> bool {
        self.px == 0.0
            && self.pct == 0.0
            && self.em == 0.0
            && self.rem == 0.0
            && self.vw == 0.0
            && self.vh == 0.0
            && self.vmin == 0.0
            && self.vmax == 0.0
    }

    fn add(a: &Lin, b: &Lin) -> Lin {
        Lin {
            px: a.px + b.px,
            pct: a.pct + b.pct,
            em: a.em + b.em,
            rem: a.rem + b.rem,
            vw: a.vw + b.vw,
            vh: a.vh + b.vh,
            vmin: a.vmin + b.vmin,
            vmax: a.vmax + b.vmax,
            has_pct: a.has_pct || b.has_pct,
        }
    }

    fn scaled(&self, k: f64) -> Lin {
        Lin {
            px: self.px * k,
            pct: self.pct * k,
            em: self.em * k,
            rem: self.rem * k,
            vw: self.vw * k,
            vh: self.vh * k,
            vmin: self.vmin * k,
            vmax: self.vmax * k,
            has_pct: self.has_pct,
        }
    }

    pub fn is_negative(&self) -> bool {
        self.px < 0.0
            || self.pct < 0.0
            || self.em < 0.0
            || self.rem < 0.0
            || self.vw < 0.0
            || self.vh < 0.0
            || self.vmin < 0.0
            || self.vmax < 0.0
    }

    /// True when the only non-zero term is em/percent (font-size keyword factor carries through).
    pub fn is_pure_relative_font(&self) -> bool {
        self.px == 0.0 && self.rem == 0.0 && self.vw == 0.0 && self.vh == 0.0 && self.vmin == 0.0 && self.vmax == 0.0
    }

    pub fn unit(v: f64, unit: &str) -> Option<Lin> {
        let mut l = Lin::default();
        match unit {
            "px" => l.px = v,
            "" => return if v == 0.0 { Some(l) } else { None },
            "%" => {
                l.pct = v;
                l.has_pct = true;
            }
            "em" => l.em = v,
            "rem" => l.rem = v,
            "ex" | "ch" => l.em = v * 0.5,
            "cap" => l.em = v * 0.7,
            "ic" => l.em = v,
            "lh" => l.em = v * 1.2,
            "rlh" => l.rem = v * 1.2,
            "vw" | "svw" | "lvw" | "dvw" | "vi" | "svi" | "lvi" | "dvi" | "cqw" | "cqi" => l.vw = v,
            "vh" | "svh" | "lvh" | "dvh" | "vb" | "svb" | "lvb" | "dvb" | "cqh" | "cqb" => l.vh = v,
            "vmin" | "svmin" | "lvmin" | "dvmin" | "cqmin" => l.vmin = v,
            "vmax" | "svmax" | "lvmax" | "dvmax" | "cqmax" => l.vmax = v,
            "pt" => l.px = v * 4.0 / 3.0,
            "pc" => l.px = v * 16.0,
            "in" => l.px = v * 96.0,
            "cm" => l.px = v * 96.0 / 2.54,
            "mm" => l.px = v * 96.0 / 25.4,
            "q" => l.px = v * 96.0 / 101.6,
            _ => return None,
        }
        Some(l)
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum MathFn {
    Min,
    Max,
    Clamp,
}

/// Specified (context-free) length-ish value.
#[derive(Clone, Debug, PartialEq)]
pub(crate) enum LenSpec {
    Auto,
    None,
    Normal,
    Content,
    MinContent,
    MaxContent,
    FitContent,
    Lin(Lin),
    Fn(MathFn, Vec<Lin>),
}

/// What em/rem/viewport units resolve against.
#[derive(Clone, Copy, Debug)]
pub(crate) struct LenCtx {
    pub em: f64,
    pub rem: f64,
    pub vw: f64,
    pub vh: f64,
}

impl LenCtx {
    pub fn px(&self, l: &Lin) -> f64 {
        l.px + l.em * self.em + l.rem * self.rem + l.vw * self.vw / 100.0 + l.vh * self.vh / 100.0
            + l.vmin * smin(self.vw, self.vh) / 100.0
            + l.vmax * smax(self.vw, self.vh) / 100.0
    }

    pub fn length_lin(&self, l: &Lin) -> Length {
        let p = self.px(l);
        if !l.has_pct {
            return Length::Px(p);
        }
        if p == 0.0 {
            return Length::Percent(l.pct);
        }
        if l.pct == 0.0 {
            return Length::Px(p);
        }
        Length::Calc { px: p, percent: l.pct }
    }

    pub fn length(&self, s: &LenSpec) -> Length {
        match s {
            LenSpec::Auto | LenSpec::Content | LenSpec::MinContent | LenSpec::MaxContent | LenSpec::FitContent => {
                Length::Auto
            }
            LenSpec::None => Length::None,
            LenSpec::Normal => Length::Px(0.0),
            LenSpec::Lin(l) => self.length_lin(l),
            LenSpec::Fn(f, args) => {
                let vals: Vec<Length> = args.iter().map(|a| self.length_lin(a)).collect();
                if vals.iter().all(|v| matches!(v, Length::Px(_))) {
                    let n: Vec<f64> = vals.iter().map(|v| if let Length::Px(x) = v { *x } else { 0.0 }).collect();
                    return Length::Px(apply(*f, &n));
                }
                if vals.iter().all(|v| matches!(v, Length::Percent(_))) {
                    let n: Vec<f64> = vals.iter().map(|v| if let Length::Percent(x) = v { *x } else { 0.0 }).collect();
                    return Length::Percent(apply(*f, &n));
                }
                // Mixed px/% inside min()/max()/clamp() cannot be resolved without a basis.
                if *f == MathFn::Clamp && vals.len() == 3 {
                    return vals[1];
                }
                vals.first().copied().unwrap_or(Length::Auto)
            }
        }
    }
}

fn apply(f: MathFn, n: &[f64]) -> f64 {
    match f {
        MathFn::Min => array_min(n).unwrap_or(0.0),
        MathFn::Max => array_max(n).unwrap_or(0.0),
        MathFn::Clamp => {
            if n.len() == 3 {
                smax(n[0], smin(n[1], n[2]))
            } else {
                n.first().copied().unwrap_or(0.0)
            }
        }
    }
}

// MARK: - Parsing

/// Parses a single length/percentage token, including calc().
pub(crate) fn lin(token: &str) -> Option<Lin> {
    if let Some((v, u)) = text::dimension(token) {
        return Lin::unit(v, &u);
    }
    if let Some((name, args)) = text::function(token)
        && (name == "calc" || name == "-webkit-calc")
    {
        let cv = Calc::parse(args)?;
        if cv.is_num {
            return if cv.num == 0.0 { Some(Lin::default()) } else { None };
        }
        return Some(cv.lin);
    }
    None
}

/// Which keyword forms a length-ish value accepts.
#[derive(Clone, Copy, Default)]
pub(crate) struct LenOpts {
    pub no_negative: bool,
    pub auto: bool,
    pub none: bool,
    pub normal: bool,
    pub intrinsic: bool,
}

/// Length-ish spec (`LengthParser.spec`).
pub(crate) fn spec(raw: &str, o: LenOpts) -> Option<LenSpec> {
    let t = text::lower(raw);
    match t.as_str() {
        "auto" => return if o.auto { Some(LenSpec::Auto) } else { None },
        "none" => return if o.none { Some(LenSpec::None) } else { None },
        "normal" => return if o.normal { Some(LenSpec::Normal) } else { None },
        "min-content" | "-webkit-min-content" => return if o.intrinsic { Some(LenSpec::MinContent) } else { None },
        "max-content" | "-webkit-max-content" => return if o.intrinsic { Some(LenSpec::MaxContent) } else { None },
        "fit-content" | "-webkit-fit-content" | "stretch" | "-webkit-fill-available" => {
            return if o.intrinsic { Some(LenSpec::FitContent) } else { None };
        }
        _ => {}
    }
    if let Some((name, args)) = text::function(raw)
        && (name == "min" || name == "max" || name == "clamp")
    {
        let parts = text::split_top_level(args, b',');
        let mut lins: Vec<Lin> = Vec::new();
        for p in &parts {
            if let Some(l) = lin(p) {
                lins.push(l);
            } else if let Some(cv) = Calc::parse(p)
                && !cv.is_num
            {
                lins.push(cv.lin);
            } else {
                return None;
            }
        }
        if name == "clamp" && lins.len() != 3 {
            return None;
        }
        if lins.is_empty() {
            return None;
        }
        let f = if name == "min" {
            MathFn::Min
        } else if name == "max" {
            MathFn::Max
        } else {
            MathFn::Clamp
        };
        return Some(LenSpec::Fn(f, lins));
    }
    let l = lin(raw)?;
    if o.no_negative && !raw.starts_with("calc") && !raw.starts_with("-webkit-calc") && l.is_negative() {
        return None;
    }
    Some(LenSpec::Lin(l))
}

pub(crate) const ANY: LenOpts = LenOpts { no_negative: false, auto: false, none: false, normal: false, intrinsic: false };
pub(crate) const NON_NEG: LenOpts = LenOpts { no_negative: true, ..ANY };

/// Minimal calc() evaluator producing a linear combination of units.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct CalcValue {
    pub lin: Lin,
    pub num: f64,
    pub is_num: bool,
}

pub(crate) struct Calc<'a> {
    b: &'a [u8],
    i: usize,
}

impl<'a> Calc<'a> {
    pub fn parse(s: &str) -> Option<CalcValue> {
        let mut p = Calc { b: s.as_bytes(), i: 0 };
        let v = p.sum()?;
        p.ws();
        if p.i == p.b.len() { Some(v) } else { None }
    }

    fn ws(&mut self) {
        while self.i < self.b.len() && is_ws(self.b[self.i]) {
            self.i += 1;
        }
    }

    fn sum(&mut self) -> Option<CalcValue> {
        let mut l = self.product()?;
        loop {
            self.ws();
            if !(self.i < self.b.len() && (self.b[self.i] == b'+' || self.b[self.i] == b'-')) {
                return Some(l);
            }
            let neg = self.b[self.i] == b'-';
            self.i += 1;
            let r = self.product()?;
            l = add(&l, &if neg { scale(&r, -1.0) } else { r })?;
        }
    }

    fn product(&mut self) -> Option<CalcValue> {
        let mut l = self.unit()?;
        loop {
            self.ws();
            if !(self.i < self.b.len() && (self.b[self.i] == b'*' || self.b[self.i] == b'/')) {
                return Some(l);
            }
            let div = self.b[self.i] == b'/';
            self.i += 1;
            let r = self.unit()?;
            if div {
                if !(r.is_num && r.num != 0.0) {
                    return None;
                }
                l = scale(&l, 1.0 / r.num);
            } else if r.is_num {
                l = scale(&l, r.num);
            } else if l.is_num {
                l = scale(&r, l.num);
            } else {
                return None;
            }
        }
    }

    fn unit(&mut self) -> Option<CalcValue> {
        self.ws();
        if self.i >= self.b.len() {
            return None;
        }
        if self.b[self.i] == b'(' {
            self.i += 1;
            let v = self.sum()?;
            self.ws();
            if !(self.i < self.b.len() && self.b[self.i] == b')') {
                return None;
            }
            self.i += 1;
            return Some(v);
        }
        // nested calc(
        for prefix in [&b"calc("[..], &b"-webkit-calc("[..]] {
            if self.i + prefix.len() <= self.b.len()
                && self.b[self.i..self.i + prefix.len()].iter().zip(prefix).all(|(a, b)| (a | 0x20) == (b | 0x20))
            {
                self.i += prefix.len() - 1;
                return self.unit();
            }
        }
        let v = text::scan_number(self.b, &mut self.i)?;
        let mut j = self.i;
        if j < self.b.len() && self.b[j] == b'%' {
            j += 1;
        } else {
            while j < self.b.len() && (self.b[j] | 0x20) >= 97 && (self.b[j] | 0x20) <= 122 {
                j += 1;
            }
        }
        let u = text::lower(&text::decode(&self.b[self.i..j]));
        self.i = j;
        if u.is_empty() {
            return Some(CalcValue { num: v, is_num: true, ..CalcValue::default() });
        }
        let l = Lin::unit(v, &u)?;
        Some(CalcValue { lin: l, ..CalcValue::default() })
    }
}

fn scale(v: &CalcValue, k: f64) -> CalcValue {
    CalcValue { lin: v.lin.scaled(k), num: v.num * k, is_num: v.is_num }
}

fn add(a: &CalcValue, b: &CalcValue) -> Option<CalcValue> {
    if a.is_num && b.is_num {
        return Some(CalcValue { num: a.num + b.num, is_num: true, ..CalcValue::default() });
    }
    if a.is_num {
        return if a.num == 0.0 { Some(*b) } else { None };
    }
    if b.is_num {
        return if b.num == 0.0 { Some(*a) } else { None };
    }
    Some(CalcValue { lin: Lin::add(&a.lin, &b.lin), ..CalcValue::default() })
}

/// Parses a plain number, also accepting calc() of numbers.
pub(crate) fn parse_number(raw: &str) -> Option<f64> {
    if let Some(n) = text::number(raw) {
        return Some(n);
    }
    if let Some((name, args)) = text::function(raw)
        && name == "calc"
        && let Some(v) = Calc::parse(args)
        && v.is_num
    {
        return Some(v.num);
    }
    None
}
