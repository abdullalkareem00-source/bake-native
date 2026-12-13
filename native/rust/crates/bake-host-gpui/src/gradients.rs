//! CSS gradients GPUI's two-stop linear fill cannot represent.
use bake_css::{BackgroundStyle, LinearGradient, Rgba};

pub(crate) fn needs_image(bg: &BackgroundStyle) -> bool {
    bg.background_radial.is_some()
        || bg.background_conic.is_some()
        || bg
            .background_gradient
            .as_ref()
            .is_some_and(|g| g.stops.len() > 2)
}

// Interpolate in premultiplied sRGB, then give GPUI straight BGRA like the image decoder.
fn color(stops: &[(Rgba, f64)], t: f64) -> image::Rgba<u8> {
    let i = stops.partition_point(|(_, p)| *p <= t);
    let (a, start) = stops[i.saturating_sub(1)];
    let (b, end) = stops[i.min(stops.len() - 1)];
    let u = if end > start {
        (t - start) / (end - start)
    } else {
        0.0
    };
    let (x, y) = (a.a * (1.0 - u), b.a * u);
    let alpha = x + y;
    if alpha == 0.0 {
        return image::Rgba([0; 4]);
    }
    let channel = |l, r| ((l * x + r * y) * 255.0 / alpha + 0.5) as u8;
    image::Rgba([
        channel(a.b, b.b),
        channel(a.g, b.g),
        channel(a.r, b.r),
        (alpha * 255.0 + 0.5) as u8,
    ])
}

pub(crate) fn raster(bg: &BackgroundStyle, width: u32, height: u32, scale: f32) -> image::RgbaImage {
    let scale = f64::from(scale);
    let (w, h) = (width as f64 / scale, height as f64 / scale);
    let draw = |stops: Vec<(Rgba, f64)>, sample: &dyn Fn(f64, f64) -> f64| {
        image::RgbaImage::from_fn(width, height, |x, y| {
            color(
                &stops,
                sample((x as f64 + 0.5) / scale, (y as f64 + 0.5) / scale),
            )
        })
    };
    if let Some(g) = &bg.background_radial {
        let (cx, cy, rx, ry) = g.geometry(w, h);
        return draw(g.resolved_stops(rx), &|x, y| {
            if rx <= 0.0 || ry <= 0.0 {
                return f64::INFINITY;
            }
            let (dx, dy) = ((x - cx) / rx, (y - cy) / ry);
            (dx * dx + dy * dy).sqrt()
        });
    }
    if let Some(g) = &bg.background_conic {
        let (cx, cy) = g.center_px(w, h);
        return draw(g.resolved_stops(), &|x, y| {
            ((x - cx).atan2(cy - y).to_degrees() - g.from).rem_euclid(360.0) / 360.0
        });
    }
    let g = bg.background_gradient.as_ref().unwrap();
    let angle = g.angle(w, h);
    let length = LinearGradient::line_length(w, h, angle);
    let (sin, cos) = angle.to_radians().sin_cos();
    draw(g.resolved_stops(length), &|x, y| {
        0.5 + ((x - w / 2.0) * sin - (y - h / 2.0) * cos) / length
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use bake_css::Rare;
    use bake_css::{
        ConicGradient, GradientDirection, GradientStop, Length, RadialGradient, RadialShape,
        RadialSize,
    };

    fn stop(color: Rgba) -> GradientStop {
        GradientStop {
            color,
            position: None,
        }
    }

    #[test]
    fn linear_stops_interpolate_alpha_without_darkening_the_middle_color() {
        let mut bg = Rare::<BackgroundStyle>::new();
        let red = Rgba {
            r: 1.0,
            ..Rgba::BLACK
        };
        bg.write().background_gradient = Some(LinearGradient {
            direction: GradientDirection::Angle(90.0),
            stops: vec![stop(Rgba::TRANSPARENT), stop(red), stop(Rgba::BLACK)],
        });
        let row = raster(&bg, 5, 1, 1.0);
        assert_eq!(row[(0, 0)].0, [0, 0, 255, 51]);
        assert_eq!(row[(2, 0)].0, [0, 0, 255, 255]);
        assert_eq!(row[(4, 0)].0, [0, 0, 51, 255]);
    }

    #[test]
    fn ellipse_uses_both_radii_and_conic_angles_run_clockwise_from_the_top() {
        let center = (Length::Percent(50.0), Length::Percent(50.0));
        let stops = vec![stop(Rgba::BLACK), stop(Rgba::WHITE)];
        let mut bg = Rare::<BackgroundStyle>::new();
        bg.write().background_radial = Some(RadialGradient {
            shape: RadialShape::Ellipse,
            size: RadialSize::ClosestSide,
            center,
            stops: stops.clone(),
        });
        let ellipse = raster(&bg, 9, 3, 1.0);
        assert_eq!(ellipse[(4, 1)].0, [0, 0, 0, 255]);
        assert_eq!(ellipse[(7, 1)].0, [170, 170, 170, 255]);
        assert_eq!(ellipse[(4, 2)], ellipse[(7, 1)]);
        bg.write().background_radial = None;
        bg.write().background_conic = Some(ConicGradient {
            center,
            stops,
            from: 90.0,
        });
        let turn = raster(&bg, 3, 3, 1.0);
        assert_eq!(
            [(2, 1), (1, 2), (0, 1), (1, 0)].map(|p| turn[p].0[0]),
            [0, 64, 128, 191]
        );
    }
}
