#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SvgRgba {
    pub r: f64,
    pub g: f64,
    pub b: f64,
    pub a: f64,
}

impl SvgRgba {
    pub const BLACK: Self = Self::new(0.0, 0.0, 0.0, 1.0);

    /// Constructs an sRGB color with components in 0...1.
    pub const fn new(r: f64, g: f64, b: f64, a: f64) -> Self {
        Self { r, g, b, a }
    }

    pub fn from_hex(rgb: u32) -> Self {
        Self::new(
            f64::from((rgb >> 16) & 255) / 255.0,
            f64::from((rgb >> 8) & 255) / 255.0,
            f64::from(rgb & 255) / 255.0,
            1.0,
        )
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum SvgPaint {
    None,
    CurrentColor,
    Color(SvgRgba),
}

/// Parses a fill or stroke value, including the fallback after a paint server URL.
pub fn parse_paint(raw: &str) -> Option<SvgPaint> {
    let value = crate::number::trim_spaces_and_newlines(raw).to_lowercase();
    let mut fallback = value.as_str();
    while fallback.starts_with("url(") {
        let Some((_, rest)) = fallback.split_once(')') else {
            return Some(SvgPaint::None);
        };
        fallback = crate::number::trim_spaces_and_newlines(rest);
    }
    match fallback {
        "none" => Some(SvgPaint::None),
        "currentcolor" => Some(SvgPaint::CurrentColor),
        _ => parse_color_value(fallback)
            .map(SvgPaint::Color)
            .or_else(|| value.starts_with("url(").then_some(SvgPaint::None)),
    }
}

/// Parses an sRGB color in hex, functional, or keyword notation.
pub fn parse_color(raw: &str) -> Option<SvgRgba> {
    parse_color_value(&crate::number::trim_spaces_and_newlines(raw).to_lowercase())
}

fn parse_color_value(value: &str) -> Option<SvgRgba> {
    if value == "transparent" {
        return Some(SvgRgba::new(0.0, 0.0, 0.0, 0.0));
    }
    if let Some(hex) = value.strip_prefix('#') {
        return parse_hex(hex);
    }
    if value.starts_with("rgb") || value.starts_with("hsl") {
        return parse_function(value, value.starts_with("hsl"));
    }
    let index = NAMED_COLORS
        .binary_search_by_key(&value, |&(name, _)| name)
        .ok()?;
    Some(SvgRgba::from_hex(NAMED_COLORS[index].1))
}

fn parse_hex(s: &str) -> Option<SvgRgba> {
    let (bits, mask) = match s.len() {
        3 | 4 => (4, 15),
        6 | 8 => (8, 255),
        _ => return None,
    };
    if !s.bytes().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let value = u32::from_str_radix(s, 16).ok()?;
    let component = |shift| f64::from((value >> (bits * shift)) & mask) / f64::from(mask);
    let alpha = s.len() == 4 || s.len() == 8;
    let offset = u32::from(alpha);
    Some(SvgRgba::new(
        component(2 + offset),
        component(1 + offset),
        component(offset),
        if alpha { component(0) } else { 1.0 },
    ))
}

fn parse_function(value: &str, hsl: bool) -> Option<SvgRgba> {
    let open = value.find('(')?;
    let close = value.rfind(')')?;
    let inner = value.get(open + 1..close)?;
    let parts: Vec<_> = inner
        .split(['/', ',', ' ', '\t', '\n'])
        .filter(|s| !s.is_empty())
        .collect();
    let (&first, &second, &third, alpha) = match parts.as_slice() {
        [first, second, third] => (first, second, third, 1.0),
        [first, second, third, alpha] => (first, second, third, clamp(component(alpha, 1.0)?)),
        _ => return None,
    };
    if !hsl {
        return Some(SvgRgba::new(
            clamp(component(first, 255.0)?),
            clamp(component(second, 255.0)?),
            clamp(component(third, 255.0)?),
            alpha,
        ));
    }
    if !second.ends_with('%') && crate::number::double(second).is_none() {
        return None;
    }
    let mut h = component(first, 1.0)?;
    if first.ends_with('%') {
        h *= 360.0;
    }
    h = ((h % 360.0 + 360.0) % 360.0) / 360.0;
    let s = clamp(component(second, 100.0)?);
    let l = clamp(component(third, 100.0)?);
    let m2 = if l <= 0.5 {
        l * (s + 1.0)
    } else {
        l + s - l * s
    };
    let m1 = l * 2.0 - m2;
    let hue = |mut t: f64| {
        if t < 0.0 {
            t += 1.0;
        }
        if t > 1.0 {
            t -= 1.0;
        }
        if t * 6.0 < 1.0 {
            return m1 + (m2 - m1) * t * 6.0;
        }
        if t * 2.0 < 1.0 {
            return m2;
        }
        if t * 3.0 < 2.0 {
            return m1 + (m2 - m1) * (2.0 / 3.0 - t) * 6.0;
        }
        m1
    };
    Some(SvgRgba::new(
        hue(h + 1.0 / 3.0),
        hue(h),
        hue(h - 1.0 / 3.0),
        alpha,
    ))
}

fn component(s: &str, scale: f64) -> Option<f64> {
    if let Some(number) = s.strip_suffix('%') {
        Some(crate::number::double(number)? / 100.0)
    } else {
        Some(crate::number::double(s.strip_suffix("deg").unwrap_or(s))? / scale)
    }
}

pub(crate) fn clamp(value: f64) -> f64 {
    // Swift's max(0, value) yields zero for NaN.
    if value.is_nan() {
        0.0
    } else {
        value.clamp(0.0, 1.0)
    }
}

const NAMED_COLORS: &[(&str, u32)] = &[
    ("aliceblue", 0xF0F8FF),
    ("antiquewhite", 0xFAEBD7),
    ("aqua", 0x00FFFF),
    ("aquamarine", 0x7FFFD4),
    ("azure", 0xF0FFFF),
    ("beige", 0xF5F5DC),
    ("bisque", 0xFFE4C4),
    ("black", 0x000000),
    ("blanchedalmond", 0xFFEBCD),
    ("blue", 0x0000FF),
    ("blueviolet", 0x8A2BE2),
    ("brown", 0xA52A2A),
    ("burlywood", 0xDEB887),
    ("cadetblue", 0x5F9EA0),
    ("chartreuse", 0x7FFF00),
    ("chocolate", 0xD2691E),
    ("coral", 0xFF7F50),
    ("cornflowerblue", 0x6495ED),
    ("cornsilk", 0xFFF8DC),
    ("crimson", 0xDC143C),
    ("cyan", 0x00FFFF),
    ("darkblue", 0x00008B),
    ("darkcyan", 0x008B8B),
    ("darkgoldenrod", 0xB8860B),
    ("darkgray", 0xA9A9A9),
    ("darkgreen", 0x006400),
    ("darkgrey", 0xA9A9A9),
    ("darkkhaki", 0xBDB76B),
    ("darkmagenta", 0x8B008B),
    ("darkolivegreen", 0x556B2F),
    ("darkorange", 0xFF8C00),
    ("darkorchid", 0x9932CC),
    ("darkred", 0x8B0000),
    ("darksalmon", 0xE9967A),
    ("darkseagreen", 0x8FBC8F),
    ("darkslateblue", 0x483D8B),
    ("darkslategray", 0x2F4F4F),
    ("darkslategrey", 0x2F4F4F),
    ("darkturquoise", 0x00CED1),
    ("darkviolet", 0x9400D3),
    ("deeppink", 0xFF1493),
    ("deepskyblue", 0x00BFFF),
    ("dimgray", 0x696969),
    ("dimgrey", 0x696969),
    ("dodgerblue", 0x1E90FF),
    ("firebrick", 0xB22222),
    ("floralwhite", 0xFFFAF0),
    ("forestgreen", 0x228B22),
    ("fuchsia", 0xFF00FF),
    ("gainsboro", 0xDCDCDC),
    ("ghostwhite", 0xF8F8FF),
    ("gold", 0xFFD700),
    ("goldenrod", 0xDAA520),
    ("gray", 0x808080),
    ("green", 0x008000),
    ("greenyellow", 0xADFF2F),
    ("grey", 0x808080),
    ("honeydew", 0xF0FFF0),
    ("hotpink", 0xFF69B4),
    ("indianred", 0xCD5C5C),
    ("indigo", 0x4B0082),
    ("ivory", 0xFFFFF0),
    ("khaki", 0xF0E68C),
    ("lavender", 0xE6E6FA),
    ("lavenderblush", 0xFFF0F5),
    ("lawngreen", 0x7CFC00),
    ("lemonchiffon", 0xFFFACD),
    ("lightblue", 0xADD8E6),
    ("lightcoral", 0xF08080),
    ("lightcyan", 0xE0FFFF),
    ("lightgoldenrodyellow", 0xFAFAD2),
    ("lightgray", 0xD3D3D3),
    ("lightgreen", 0x90EE90),
    ("lightgrey", 0xD3D3D3),
    ("lightpink", 0xFFB6C1),
    ("lightsalmon", 0xFFA07A),
    ("lightseagreen", 0x20B2AA),
    ("lightskyblue", 0x87CEFA),
    ("lightslategray", 0x778899),
    ("lightslategrey", 0x778899),
    ("lightsteelblue", 0xB0C4DE),
    ("lightyellow", 0xFFFFE0),
    ("lime", 0x00FF00),
    ("limegreen", 0x32CD32),
    ("linen", 0xFAF0E6),
    ("magenta", 0xFF00FF),
    ("maroon", 0x800000),
    ("mediumaquamarine", 0x66CDAA),
    ("mediumblue", 0x0000CD),
    ("mediumorchid", 0xBA55D3),
    ("mediumpurple", 0x9370DB),
    ("mediumseagreen", 0x3CB371),
    ("mediumslateblue", 0x7B68EE),
    ("mediumspringgreen", 0x00FA9A),
    ("mediumturquoise", 0x48D1CC),
    ("mediumvioletred", 0xC71585),
    ("midnightblue", 0x191970),
    ("mintcream", 0xF5FFFA),
    ("mistyrose", 0xFFE4E1),
    ("moccasin", 0xFFE4B5),
    ("navajowhite", 0xFFDEAD),
    ("navy", 0x000080),
    ("oldlace", 0xFDF5E6),
    ("olive", 0x808000),
    ("olivedrab", 0x6B8E23),
    ("orange", 0xFFA500),
    ("orangered", 0xFF4500),
    ("orchid", 0xDA70D6),
    ("palegoldenrod", 0xEEE8AA),
    ("palegreen", 0x98FB98),
    ("paleturquoise", 0xAFEEEE),
    ("palevioletred", 0xDB7093),
    ("papayawhip", 0xFFEFD5),
    ("peachpuff", 0xFFDAB9),
    ("peru", 0xCD853F),
    ("pink", 0xFFC0CB),
    ("plum", 0xDDA0DD),
    ("powderblue", 0xB0E0E6),
    ("purple", 0x800080),
    ("rebeccapurple", 0x663399),
    ("red", 0xFF0000),
    ("rosybrown", 0xBC8F8F),
    ("royalblue", 0x4169E1),
    ("saddlebrown", 0x8B4513),
    ("salmon", 0xFA8072),
    ("sandybrown", 0xF4A460),
    ("seagreen", 0x2E8B57),
    ("seashell", 0xFFF5EE),
    ("sienna", 0xA0522D),
    ("silver", 0xC0C0C0),
    ("skyblue", 0x87CEEB),
    ("slateblue", 0x6A5ACD),
    ("slategray", 0x708090),
    ("slategrey", 0x708090),
    ("snow", 0xFFFAFA),
    ("springgreen", 0x00FF7F),
    ("steelblue", 0x4682B4),
    ("tan", 0xD2B48C),
    ("teal", 0x008080),
    ("thistle", 0xD8BFD8),
    ("tomato", 0xFF6347),
    ("turquoise", 0x40E0D0),
    ("violet", 0xEE82EE),
    ("wheat", 0xF5DEB3),
    ("white", 0xFFFFFF),
    ("whitesmoke", 0xF5F5F5),
    ("yellow", 0xFFFF00),
    ("yellowgreen", 0x9ACD32),
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keywords() {
        assert_eq!(
            parse_color("RebeccaPurple"),
            Some(SvgRgba::from_hex(0x663399))
        );
        assert_eq!(
            parse_color("cornflowerblue"),
            Some(SvgRgba::from_hex(0x6495ED))
        );
        assert_eq!(parse_color("transparent").unwrap().a, 0.0);
        assert_eq!(NAMED_COLORS.len(), 148);
        assert_eq!(parse_paint("none"), Some(SvgPaint::None));
        assert_eq!(parse_paint("currentColor"), Some(SvgPaint::CurrentColor));
        assert_eq!(
            parse_paint("url(#grad) red"),
            Some(SvgPaint::Color(SvgRgba::new(1.0, 0.0, 0.0, 1.0)))
        );
        assert_eq!(parse_paint("url(#grad)"), Some(SvgPaint::None));
        assert_eq!(parse_paint("notacolor"), None);
    }
}
