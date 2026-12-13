//! Device-pixel CSS backgrounds reused across frames and equal-sized elements.
use bake_css::{BackgroundStyle, Rare};
use gpui::{RenderImage, Window};
use smallvec::smallvec;
use std::sync::Arc;

#[derive(PartialEq)]
pub(crate) enum Decoration {
    Gradient {
        bg: Rare<BackgroundStyle>,
        radii: [f32; 4],
    },
    Rounded {
        radii: [f32; 4],
        widths: [f32; 4],
        border: u32,
        background: u32,
    },
}

impl Decoration {
    fn raster(&self, w: u32, h: u32, scale: f32) -> Option<image::RgbaImage> {
        match self {
            Self::Gradient { bg, radii } => {
                let mut img = crate::gradients::raster(bg, w, h, scale);
                if radii.iter().any(|&r| r > 0.0) {
                    let mut canvas =
                        bake_svg::BoxCanvas::new(w, h, bake_svg::Transform::IDENTITY, (0, 0))?;
                    bake_svg::paint_plain_box(
                        &mut canvas,
                        w as f32,
                        h as f32,
                        radii.map(|r| r * scale),
                        [0.0; 4],
                        0,
                        0xFFFF_FFFF,
                    );
                    let mask = canvas.finish().data;
                    let raw: &mut [u8] = img.as_mut();
                    for (px, m) in raw.chunks_exact_mut(4).zip(mask.chunks_exact(4)) {
                        let ma = m[3] as u32;
                        if ma == 0 {
                            px.fill(0);
                        } else if ma < 255 {
                            px[3] = ((px[3] as u32 * ma + 127) / 255) as u8;
                        }
                    }
                }
                Some(img)
            }
            Self::Rounded {
                radii,
                widths,
                border,
                background,
            } => {
                let mut canvas =
                    bake_svg::BoxCanvas::new(w, h, bake_svg::Transform::IDENTITY, (0, 0))?;
                // Paint the fill and border together. An opaque rounded border hides
                // half its width of background, including along the antialiased arc.
                bake_svg::paint_plain_box(
                    &mut canvas,
                    w as f32,
                    h as f32,
                    radii.map(|r| r * scale),
                    widths.map(|b| b * scale),
                    border.rotate_left(8),
                    background.rotate_left(8),
                );
                image::RgbaImage::from_raw(w, h, crate::images::straight_bgra(canvas.finish().data))
            }
        }
    }
}

struct Entry {
    key: (Decoration, u32, u32, f32),
    image: Arc<RenderImage>,
    used: bool,
}

#[derive(Default)]
pub(crate) struct DecorationCache(Vec<Entry>);

impl DecorationCache {
    pub fn begin_frame(&mut self, window: &mut Window) {
        self.0.retain_mut(|entry| {
            if std::mem::take(&mut entry.used) {
                return true;
            }
            let _ = window.drop_image(entry.image.clone());
            false
        });
    }

    pub fn get(
        &mut self,
        decoration: Decoration,
        w: f32,
        h: f32,
        scale: f32,
    ) -> Option<Arc<RenderImage>> {
        // Bound texture dimensions even for a background spanning a long page.
        let scale = match decoration {
            Decoration::Gradient { .. } => scale.min(4096.0 / w.max(h)),
            Decoration::Rounded { .. } => {
                // Keep oversize layers on the GPU instead of resampling a thin border.
                if w.max(h) * scale > 4096.0 || w * h * scale * scale > 1_048_576.0 {
                    return None;
                }
                scale
            }
        };
        let width = (w * scale).round().max(1.0) as u32;
        let height = (h * scale).round().max(1.0) as u32;
        let key = (decoration, width, height, scale);
        if let Some(entry) = self.0.iter_mut().find(|e| e.key == key) {
            entry.used = true;
            return Some(entry.image.clone());
        }
        let pixels = key.0.raster(width, height, scale)?;
        let image = Arc::new(RenderImage::new(smallvec![image::Frame::new(pixels)]));
        self.0.push(Entry {
            key,
            image: image.clone(),
            used: true,
        });
        Some(image)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rounded_card_blends_its_border_once_over_the_inset_fill() {
        let card = Decoration::Rounded {
            radii: [14.0; 4],
            widths: [1.0; 4],
            border: 0xff1d1d1f,
            background: 0xfffde2e1,
        };
        let image = card.raster(120, 35, 1.0).unwrap();
        assert_eq!(image.get_pixel(0, 0)[3], 0);
        assert_eq!(image.get_pixel(60, 0).0, [31, 29, 29, 255]);
        assert_eq!(image.get_pixel(60, 1).0, [225, 226, 253, 255]);
        // Chromium's top edge over white, from the tablet layout card.
        for (x, expected) in [(9, 222u8), (11, 135), (13, 50)] {
            let [_, _, red, a] = image.get_pixel(x, 0).0;
            let blended = (red as f32 * a as f32 / 255.0).round() as u8 + (255 - a);
            assert!(blended.abs_diff(expected) <= 4, "{x}: {blended}");
        }
    }

    #[test]
    fn hollow_border_scales_with_device_pixels_and_keeps_its_inside_clear() {
        let ring = Decoration::Rounded {
            radii: [4.0; 4],
            widths: [1.0; 4],
            border: 0x80ff0000,
            background: 0,
        };
        let image = ring.raster(32, 32, 2.0).unwrap();
        assert_eq!(image.get_pixel(1, 1)[3], 0);
        assert_eq!(image.get_pixel(16, 1).0, [0, 0, 255, 128]);
        assert_eq!(image.get_pixel(16, 2)[3], 0);
    }

    #[test]
    fn rounded_gradient_masks_outer_corners_and_preserves_center() {
        let mut bg = Rare::<BackgroundStyle>::new();
        bg.write().background_gradient = Some(bake_css::LinearGradient {
            direction: bake_css::GradientDirection::Angle(135.0),
            stops: vec![
                bake_css::GradientStop { color: bake_css::Rgba::BLACK, position: None },
                bake_css::GradientStop { color: bake_css::Rgba::WHITE, position: None },
            ],
        });
        let grad = Decoration::Gradient { bg, radii: [10.0; 4] };
        let image = grad.raster(32, 32, 1.0).unwrap();
        assert_eq!(image.get_pixel(0, 0)[3], 0);
        assert_eq!(image.get_pixel(31, 0)[3], 0);
        assert_eq!(image.get_pixel(16, 16)[3], 255);
    }
}
