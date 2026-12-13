use crate::style::Dim;

pub(super) fn parse_presentational_dim(raw: &str) -> Option<Dim> {
    let s = raw.trim();
    if s.is_empty() {
        return None;
    }
    if let Some(pct) = s.strip_suffix('%') {
        let v: f32 = pct.trim().parse().ok()?;
        return (v.is_finite() && v > 0.0).then_some(Dim::Percent(v));
    }
    let num = s.strip_suffix("px").unwrap_or(s).trim();
    let v: f32 = num.parse().ok()?;
    (v.is_finite() && v > 0.0).then_some(Dim::Point(v))
}

pub(super) fn extract_svg_root_attr<'a>(xml: &'a str, name: &str) -> Option<&'a str> {
    let open = xml.find("<svg")?;
    let rest = &xml[open..];
    let end = rest.find('>')?;
    let tag = &rest[..end];
    let needle = format!("{name}=");
    let mut pos = 0;
    while let Some(idx) = tag[pos..].find(&needle) {
        let abs = pos + idx;
        if abs > 0 && !tag.as_bytes()[abs - 1].is_ascii_whitespace() {
            pos = abs + needle.len();
            continue;
        }
        let after = &tag[abs + needle.len()..];
        let q = after.as_bytes().first().copied()?;
        if q == b'"' || q == b'\'' {
            let inner = &after[1..];
            let close = inner.find(q as char)?;
            return Some(&inner[..close]);
        }
        return None;
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn svg_intrinsic_size_uses_root_dimensions_only() {
        let svg = r#"<svg stroke-width="1" width='75%'><rect height="12"/></svg>"#;
        assert_eq!(
            extract_svg_root_attr(svg, "width").and_then(parse_presentational_dim),
            Some(Dim::Percent(75.0))
        );
        assert_eq!(extract_svg_root_attr(svg, "height"), None);
        assert_eq!(parse_presentational_dim(" 12px "), Some(Dim::Point(12.0)));
        for invalid in ["0", "-3%", "NaN", "inf", "4em"] {
            assert_eq!(parse_presentational_dim(invalid), None);
        }
    }
}
