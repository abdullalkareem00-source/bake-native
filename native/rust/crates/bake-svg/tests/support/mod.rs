#![allow(dead_code)]

use bake_svg::{Path, PathCommand, Point, Size, SvgElement, SvgRgba, Transform};
use tiny_skia::{Mask, PathBuilder};

pub fn make_logo() -> SvgElement {
    SvgElement::parse(include_str!("../../fixtures/octane-logo.svg")).unwrap()
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Pixel(pub u8, pub u8, pub u8, pub u8);

impl Pixel {
    pub const CLEAR: Self = Self(0, 0, 0, 0);

    pub fn is_close(self, other: Self, tolerance: u8) -> bool {
        self.0.abs_diff(other.0) <= tolerance
            && self.1.abs_diff(other.1) <= tolerance
            && self.2.abs_diff(other.2) <= tolerance
            && self.3.abs_diff(other.3) <= tolerance
    }
}

pub const RED: Pixel = Pixel(255, 0, 0, 255);
pub const BLUE: Pixel = Pixel(0, 0, 255, 255);

/// The shared rasterizer's output (`bake_svg::rasterize`).
pub struct Bitmap {
    scale: f64,
    raster: bake_svg::Raster,
}

impl Bitmap {
    pub fn width(&self) -> u32 {
        self.raster.width
    }
    pub fn height(&self) -> u32 {
        self.raster.height
    }

    pub fn pixel(&self, x: f64, y: f64) -> Pixel {
        let px = ((x * self.scale) as u32).min(self.width() - 1);
        let py = ((y * self.scale) as u32).min(self.height() - 1);
        let i = ((py * self.width() + px) * 4) as usize;
        let d = &self.raster.data[i..i + 4];
        // Premultiplied, as tiny-skia's Pixmap::pixel returns it.
        let p = tiny_skia::PremultipliedColorU8::from_rgba(d[0], d[1], d[2], d[3]).unwrap();
        Pixel(p.red(), p.green(), p.blue(), p.alpha())
    }
}

pub fn skia_path(path: &Path) -> Option<tiny_skia::Path> {
    let path = &path.conics_to_quads(0.01);
    let mut b = PathBuilder::new();
    for &command in path.commands() {
        match command {
            PathCommand::MoveTo(p) => b.move_to(p.x as f32, p.y as f32),
            PathCommand::LineTo(p) => b.line_to(p.x as f32, p.y as f32),
            PathCommand::QuadTo { control: c, end: p } => {
                b.quad_to(c.x as f32, c.y as f32, p.x as f32, p.y as f32)
            }
            PathCommand::CubicTo {
                control1: c1,
                control2: c2,
                end: p,
            } => b.cubic_to(
                c1.x as f32,
                c1.y as f32,
                c2.x as f32,
                c2.y as f32,
                p.x as f32,
                p.y as f32,
            ),
            PathCommand::ConicTo { .. } => unreachable!(),
            PathCommand::Close => b.close(),
        }
    }
    b.finish()
}

pub fn contains(path: &tiny_skia::Path, p: Point) -> bool {
    let mut mask = Mask::new(1, 1).unwrap();
    mask.fill_path(
        path,
        tiny_skia::FillRule::Winding,
        false,
        tiny_skia::Transform::from_translate(0.5 - p.x as f32, 0.5 - p.y as f32),
    );
    mask.data()[0] == 255
}

pub fn render_with(svg: &SvgElement, size: Size, scale: f64, color: SvgRgba) -> Bitmap {
    let w = (size.width * scale).ceil() as u32;
    let h = (size.height * scale).ceil() as u32;
    let raster = bake_svg::rasterize(svg, size, w, h, Transform::scale(scale, scale), color).unwrap();
    Bitmap { scale, raster }
}

pub fn render(xml: &str, size: Size) -> Bitmap {
    render_with(&SvgElement::parse(xml).unwrap(), size, 1.0, SvgRgba::BLACK)
}

pub fn approx(a: f64, b: f64, tolerance: f64) -> bool {
    (a - b).abs() <= tolerance
}

pub fn approx_point(a: Point, b: Point, tolerance: f64) -> bool {
    approx(a.x, b.x, tolerance) && approx(a.y, b.y, tolerance)
}
