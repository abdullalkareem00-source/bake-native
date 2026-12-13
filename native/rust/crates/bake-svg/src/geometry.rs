use crate::number::{Scanner, whitespace};

/// CSS overlapping curves: shrink all four circular radii by the same factor so they fit.
/// Order is top-left, top-right, bottom-right, bottom-left.
pub fn clamp_border_radii(w: f64, h: f64, radii: [f64; 4]) -> [f64; 4] {
    // Saturate positive infinity to the largest paint radius. NaN and negatives are square.
    let [tl, tr, br, bl] = radii.map(|r| r.max(0.0).min(f64::from(f32::MAX)));
    let mut scale = 1.0f64;
    for (sum, side) in [(tl + tr, w), (bl + br, w), (tl + bl, h), (tr + br, h)] {
        if sum > side && sum > 0.0 {
            scale = scale.min(side.max(0.0) / sum);
        }
    }
    [tl, tr, br, bl].map(|r| r * scale)
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Point {
    pub x: f64,
    pub y: f64,
}

impl Point {
    pub const ZERO: Self = Self::new(0.0, 0.0);

    pub const fn new(x: f64, y: f64) -> Self {
        Self { x, y }
    }

    pub(crate) fn is_finite(self) -> bool {
        self.x.is_finite() && self.y.is_finite()
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Size {
    pub width: f64,
    pub height: f64,
}

impl Size {
    pub const fn new(width: f64, height: f64) -> Self {
        Self { width, height }
    }

    pub(crate) fn is_positive(self) -> bool {
        self.width > 0.0 && self.height > 0.0
    }

    pub(crate) fn diagonal(self) -> f64 {
        ((self.width * self.width + self.height * self.height) / 2.0).sqrt()
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

impl Rect {
    pub const fn new(x: f64, y: f64, width: f64, height: f64) -> Self {
        Self {
            x,
            y,
            width,
            height,
        }
    }

    pub const fn size(self) -> Size {
        Size::new(self.width, self.height)
    }

    // Like CGRect.width/height, these dimensions are standardized independently of size.
    pub(crate) fn standardized_size(self) -> Size {
        Size::new(self.width.abs(), self.height.abs())
    }

    pub fn min_x(self) -> f64 {
        self.x + self.width.min(0.0)
    }

    pub fn min_y(self) -> f64 {
        self.y + self.height.min(0.0)
    }

    pub fn max_x(self) -> f64 {
        self.x + self.width.max(0.0)
    }

    pub fn max_y(self) -> f64 {
        self.y + self.height.max(0.0)
    }

    pub fn union(self, other: Self) -> Self {
        let x = self.min_x().min(other.min_x());
        let y = self.min_y().min(other.min_y());
        Self::new(
            x,
            y,
            self.max_x().max(other.max_x()) - x,
            self.max_y().max(other.max_y()) - y,
        )
    }
}

/// Affine map `(x, y) -> (a*x + c*y + tx, b*x + d*y + ty)`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Transform {
    pub a: f64,
    pub b: f64,
    pub c: f64,
    pub d: f64,
    pub tx: f64,
    pub ty: f64,
}

impl Transform {
    pub const IDENTITY: Self = Self::new(1.0, 0.0, 0.0, 1.0, 0.0, 0.0);

    pub const fn new(a: f64, b: f64, c: f64, d: f64, tx: f64, ty: f64) -> Self {
        Self { a, b, c, d, tx, ty }
    }

    pub const fn translation(x: f64, y: f64) -> Self {
        Self {
            tx: x,
            ty: y,
            ..Self::IDENTITY
        }
    }

    pub const fn scale(x: f64, y: f64) -> Self {
        Self {
            a: x,
            d: y,
            ..Self::IDENTITY
        }
    }

    pub fn apply(self, point: Point) -> Point {
        Point::new(
            self.a * point.x + self.c * point.y + self.tx,
            self.b * point.x + self.d * point.y + self.ty,
        )
    }

    /// Applies `self`, then `after`.
    pub fn then(self, after: Self) -> Self {
        let t = after.apply(Point::new(self.tx, self.ty));
        Self::new(
            after.a * self.a + after.c * self.b,
            after.b * self.a + after.d * self.b,
            after.a * self.c + after.c * self.d,
            after.b * self.c + after.d * self.d,
            t.x,
            t.y,
        )
    }

    /// Parses an SVG transform list. The rightmost transform acts on points first.
    pub fn parse(input: &str) -> Option<Self> {
        let mut s = Scanner::new(input);
        let mut result = Self::IDENTITY;
        loop {
            s.separators();
            if s.peek().is_none() {
                return Some(result);
            }
            let start = s.index;
            s.skip(|c| c.is_ascii_alphabetic());
            let name = &input[start..s.index];
            s.skip(whitespace);
            if s.peek()? != b'(' {
                return None;
            }
            s.index += 1;
            let args = s.numbers();
            s.separators();
            if s.peek()? != b')' {
                return None;
            }
            s.index += 1;
            let transform = match (name, args.as_slice()) {
                ("matrix", &[a, b, c, d, x, y]) => Self::new(a, b, c, d, x, y),
                ("translate", &[x]) => Self::translation(x, 0.0),
                ("translate", &[x, y]) => Self::translation(x, y),
                ("scale", &[x]) => Self::scale(x, x),
                ("scale", &[x, y]) => Self::scale(x, y),
                ("rotate", &[angle]) => Self::rotation(angle),
                ("rotate", &[angle, x, y]) => Self::translation(-x, -y)
                    .then(Self::rotation(angle))
                    .then(Self::translation(x, y)),
                ("skewX", &[angle]) => Self {
                    c: radians(angle).tan(),
                    ..Self::IDENTITY
                },
                ("skewY", &[angle]) => Self {
                    b: radians(angle).tan(),
                    ..Self::IDENTITY
                },
                _ => return None,
            };
            result = transform.then(result);
        }
    }

    fn rotation(angle: f64) -> Self {
        let (sin, cos) = radians(angle).sin_cos();
        Self::new(cos, sin, -sin, cos, 0.0, 0.0)
    }
}

pub(crate) fn radians(degrees: f64) -> f64 {
    degrees * std::f64::consts::PI / 180.0
}
