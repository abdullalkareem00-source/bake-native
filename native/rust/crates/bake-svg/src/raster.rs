//! The shared rasterizer (feature `raster`): [`rasterize`] draws an SVG with tiny-skia (Skia's
//! CPU raster pipeline: Chromium's renderer) into premultiplied RGBA. Every host blits these
//! pixels, so inline SVG looks the same on every platform.

use tiny_skia::{
    BlendMode, Color, FilterQuality, Mask, MaskType, PathBuilder, Pixmap, PixmapMut, PixmapPaint, Shader,
    SpreadMode, Stroke, StrokeDash,
};

use std::sync::Arc;

use crate::coverage::Coverage;
use crate::renderer::rect_path;
use crate::{
    FillRule, Gradient, GradientKind, LineCap, LineJoin, MaskKind, Paint, Path, PathCommand,
    Rect, Size, SpreadMethod, StrokeStyle, SvgCanvas, SvgElement, SvgRgba, Transform,
};

/// A rasterized SVG: `width` x `height` premultiplied RGBA8, rows top to bottom.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Raster {
    pub width: u32,
    pub height: u32,
    pub data: Vec<u8>,
}

/// Draws `svg` laid out in a `size` box (CSS px) into a `width` x `height` device-pixel bitmap;
/// `transform` maps the box's px to device px (usually the device scale and the box's
/// fractional pixel offset). None for an empty bitmap.
pub fn rasterize(
    svg: &SvgElement,
    size: Size,
    width: u32,
    height: u32,
    transform: Transform,
    current_color: SvgRgba,
) -> Option<Raster> {
    rasterize_at(svg, size, width, height, transform, current_color, (0, 0))
}

/// [`rasterize`] for a bitmap whose top-left pixel is `device_origin` in device space (the
/// whole-pixel position it is blitted at). Skia computes edges, and decides whether a shape is
/// convex, on device-space floats, so the same SVG can cover pixels differently at another
/// position; drawing with the real origin gives the pixels Chromium draws there.
pub fn rasterize_at(
    svg: &SvgElement,
    size: Size,
    width: u32,
    height: u32,
    transform: Transform,
    current_color: SvgRgba,
    device_origin: (i32, i32),
) -> Option<Raster> {
    let mut canvas = RasterCanvas::new(width, height, transform)?;
    canvas.origin = device_origin;
    crate::draw(svg, &mut canvas, size, current_color);
    let Surface::Owned(pixels) = canvas.finish() else { unreachable!("a new canvas owns its pixels") };
    Some(Raster {
        width,
        height,
        data: pixels.take(),
    })
}

/// [`rasterize_at`] into the caller's `out`: `width * height * 4` bytes of premultiplied RGBA
/// rows, top to bottom, which must be zero (transparent) on entry. No bitmap is allocated or
/// copied: a host hands its own buffer (a CGImage's, a direct ByteBuffer, a reused Vec) and the
/// pixels are drawn there. False when the size is empty or `out` is too short.
#[allow(clippy::too_many_arguments)]
pub fn rasterize_into(
    svg: &SvgElement,
    size: Size,
    width: u32,
    height: u32,
    transform: Transform,
    current_color: SvgRgba,
    device_origin: (i32, i32),
    out: &mut [u8],
) -> bool {
    let Some(len) = (width as usize).checked_mul(height as usize).and_then(|n| n.checked_mul(4)) else { return false };
    if width == 0 || height == 0 || out.len() < len {
        return false;
    }
    let mut canvas = RasterCanvas::with_surface(Surface::Borrowed { data: &mut out[..len], width, height }, transform);
    canvas.origin = device_origin;
    crate::draw(svg, &mut canvas, size, current_color);
    canvas.finish();
    true
}

/// The pixels a [`RasterCanvas`] draws into: its own, or a caller's buffer ([`rasterize_into`]).
pub enum Surface<'a> {
    Owned(Pixmap),
    Borrowed { data: &'a mut [u8], width: u32, height: u32 },
}

impl Surface<'_> {
    fn width(&self) -> u32 {
        match self {
            Surface::Owned(p) => p.width(),
            Surface::Borrowed { width, .. } => *width,
        }
    }

    fn height(&self) -> u32 {
        match self {
            Surface::Owned(p) => p.height(),
            Surface::Borrowed { height, .. } => *height,
        }
    }

    fn as_mut(&mut self) -> PixmapMut<'_> {
        match self {
            Surface::Owned(p) => p.as_mut(),
            Surface::Borrowed { data, width, height } => {
                PixmapMut::from_bytes(data, *width, *height).expect("checked by rasterize_into")
            }
        }
    }

    fn as_ref(&self) -> tiny_skia::PixmapRef<'_> {
        match self {
            Surface::Owned(p) => p.as_ref(),
            Surface::Borrowed { data, width, height } => {
                tiny_skia::PixmapRef::from_bytes(data, *width, *height).expect("checked by rasterize_into")
            }
        }
    }
}

/// Largest scratch mask kept for the next canvas (a 512 x 512 px bitmap's).
const KEPT_SCRATCH_BYTES: usize = 1 << 18;

thread_local! {
    /// The scratch mask and row spans of the last canvas this thread finished, for the next of
    /// the same size: a list draws bitmap after bitmap of one size (a chart in every row), and
    /// each would allocate, zero and free a canvas of coverage bytes for it. They are handed
    /// back as every draw leaves them: the mask zero, the spans empty.
    static SCRATCH: std::cell::Cell<Option<(Mask, Vec<(u32, u32)>)>> = const { std::cell::Cell::new(None) };
}

#[derive(Clone)]
struct State {
    transform: tiny_skia::Transform,
    /// Shared between saved states: a save copies the pointer, an intersection copies the mask
    /// only while another state still holds it (a full-canvas mask is 5 MiB at 3x).
    clip: Option<Arc<Mask>>,
}

enum Layer<'a> {
    Group { parent: Surface<'a>, opacity: f32 },
    MaskContent { parent: Surface<'a> },
    MaskShape { parent: Surface<'a>, content: Surface<'a>, kind: MaskKind },
}

/// [`SvgCanvas`] on a tiny-skia pixmap (its own, or a caller's buffer).
pub struct RasterCanvas<'a> {
    pixels: Surface<'a>,
    state: State,
    saved: Vec<State>,
    layers: Vec<Layer<'a>>,
    /// Coverage of the path being drawn (zero outside it between draws).
    scratch: Option<Mask>,
    /// Per scratch row, the x range a fill wrote (`skia::aaa::Target::touched`; empty between
    /// draws).
    touched: Vec<(u32, u32)>,
    /// The device-space position of the bitmap's top-left pixel (see [`rasterize_at`]).
    origin: (i32, i32),
}

impl<'a> RasterCanvas<'a> {
    pub fn new(width: u32, height: u32, transform: Transform) -> Option<Self> {
        Some(Self::with_surface(Surface::Owned(Pixmap::new(width, height)?), transform))
    }

    /// A canvas drawing into `pixels` (which start transparent).
    pub fn with_surface(pixels: Surface<'a>, transform: Transform) -> Self {
        Self {
            pixels,
            state: State {
                transform: skia_transform(transform),
                clip: None,
            },
            saved: Vec::new(),
            layers: Vec::new(),
            scratch: None,
            touched: Vec::new(),
            origin: (0, 0),
        }
    }

    /// The scratch mask of this canvas: the one the thread kept when it fits, else a new one.
    fn ensure_scratch(&mut self) {
        if self.scratch.is_some() {
            return;
        }
        let (w, h) = (self.pixels.width(), self.pixels.height());
        match SCRATCH.take() {
            Some((mask, touched)) if mask.width() == w && mask.height() == h => {
                self.scratch = Some(mask);
                self.touched = touched;
            }
            _ => self.scratch = Mask::new(w, h),
        }
    }

    /// The pixel rectangle a device-space box touches, within the canvas.
    fn pixel_bounds(&self, (l, t, r, b): (f64, f64, f64, f64)) -> Option<(i32, i32, i32, i32)> {
        let (w, h) = (self.pixels.width() as i32, self.pixels.height() as i32);
        let x0 = (l.floor().max(-1.0) as i32).max(0);
        let y0 = (t.floor().max(-1.0) as i32).max(0);
        let x1 = ((r.ceil().min(w as f64 + 1.0)) as i32 + 1).min(w);
        let y1 = ((b.ceil().min(h as f64 + 1.0)) as i32 + 1).min(h);
        (l.is_finite() && t.is_finite() && r.is_finite() && b.is_finite() && x0 < x1 && y0 < y1).then_some((x0, y0, x1, y1))
    }

    /// Coverage of a device-space bake-svg path (conics included) over its pixel bounds.
    fn svg_coverage(&self, path: &Path) -> Option<Coverage> {
        let (x0, y0, x1, y1) = self.pixel_bounds(hull(path)?)?;
        let mut coverage = Coverage::new(x0, y0, x1, y1);
        coverage.svg_path(path);
        Some(coverage)
    }

    /// Coverage of a device-space tiny-skia path (a stroke's outline).
    fn skia_coverage(&self, path: &tiny_skia::Path) -> Option<Coverage> {
        let b = path.bounds();
        let (x0, y0, x1, y1) = self.pixel_bounds((b.left() as f64, b.top() as f64, b.right() as f64, b.bottom() as f64))?;
        let mut coverage = Coverage::new(x0, y0, x1, y1);
        coverage.path(path);
        Some(coverage)
    }

    /// The device transform for the Skia port: the canvas transform moved to the bitmap's
    /// device origin (Skia's matrix maps to device space; the bitmap is a tile of it).
    fn skia_matrix(&self) -> crate::skia::Matrix {
        let t = self.state.transform;
        let (ox, oy) = (self.origin.0 as f32, self.origin.1 as f32);
        crate::skia::Matrix { sx: t.sx, kx: t.kx, tx: t.tx + ox, ky: t.ky, sy: t.sy, ty: t.ty + oy }
    }

    /// Fills a device-space Skia port path with a device-space paint, through the clip.
    fn fill_device(&mut self, path: &crate::skia::SkPath, paint: &tiny_skia::Paint<'_>) {
        let Some((l, t, r, b)) = path.bounds() else { return };
        let (ox, oy) = self.origin;
        let (l, t, r, b) = (l - ox as f32, t - oy as f32, r - ox as f32, b - oy as f32);
        let (w, h) = (self.pixels.width() as i32, self.pixels.height() as i32);
        if !l.is_finite()
            || !t.is_finite()
            || !r.is_finite()
            || !b.is_finite()
            || l <= (i32::MIN + 1) as f32
            || t <= (i32::MIN + 1) as f32
            || r >= (i32::MAX - 1) as f32
            || b >= (i32::MAX - 1) as f32
        {
            return;
        }
        let x0 = (l.floor() as i32 - 1).clamp(0, w);
        let y0 = (t.floor() as i32 - 1).clamp(0, h);
        let x1 = (r.ceil() as i32 + 1).clamp(0, w);
        let y1 = (b.ceil() as i32 + 1).clamp(0, h);
        if x0 >= x1 || y0 >= y1 {
            return;
        }
        self.ensure_scratch();
        let Some(scratch) = self.scratch.as_mut() else { return };
        let stride = w as usize;
        if self.touched.len() != h as usize {
            self.touched = vec![(u32::MAX, 0); h as usize];
        }
        {
            let mut target = crate::skia::aaa::Target {
                data: scratch.data_mut(),
                width: w,
                origin: (ox, oy),
                clip: (ox, oy, ox + w, oy + h),
                touched: Some(&mut self.touched),
            };
            crate::skia::aaa::fill_path(path, &mut target);
        }
        // Only the pixels the fill wrote: the rest of the scratch mask is zero.
        let rows = || (0..h).filter_map(|y| {
            let (a, b) = self.touched[y as usize];
            (a < b).then_some((y, a as i32, b as i32))
        });
        if let Some(clip) = &self.state.clip {
            for (y, a, b) in rows() {
                let r = y as usize * stride + a as usize..y as usize * stride + b as usize;
                for (s, c) in scratch.data_mut()[r.clone()].iter_mut().zip(&clip.data()[r]) {
                    *s = ((*s as u32 * *c as u32 + 127) / 255) as u8;
                }
            }
        }
        blend_rows(&mut self.pixels.as_mut(), scratch, rows(), (x0, y0, x1, y1), paint);
        for y in 0..h as usize {
            let (a, b) = self.touched[y];
            if a < b {
                scratch.data_mut()[y * stride + a as usize..y * stride + b as usize].fill(0);
                self.touched[y] = (u32::MAX, 0);
            }
        }
    }

    /// Skia's stroker (conics stroked as conics) in user space with the device scale as its
    /// resolution, the outline mapped to device space and filled with analytic AA.
    fn stroke_outline(&mut self, src: &crate::skia::SkPath, paint: &Paint<'_>, style: &StrokeStyle, res_scale: f32) {
        let rec = crate::skia::stroke::StrokeRec {
            width: style.width as f32,
            miter_limit: style.miter_limit as f32,
            cap: match style.line_cap {
                LineCap::Butt => crate::skia::stroke::Cap::Butt,
                LineCap::Round => crate::skia::stroke::Cap::Round,
                LineCap::Square => crate::skia::stroke::Cap::Square,
            },
            join: match style.line_join {
                LineJoin::Miter => crate::skia::stroke::Join::Miter,
                LineJoin::Round => crate::skia::stroke::Join::Round,
                LineJoin::Bevel => crate::skia::stroke::Join::Bevel,
            },
            res_scale,
        };
        let mut outline = crate::skia::stroke::stroke_path(src, &rec);
        outline.transform(&self.skia_matrix());
        let Some(paint) = self.device_paint(paint) else { return };
        self.fill_device(&outline, &paint);
    }

    fn device(&self) -> Transform {
        let t = self.state.transform;
        Transform::new(t.sx as f64, t.ky as f64, t.kx as f64, t.sy as f64, t.tx as f64, t.ty as f64)
    }

    /// Paints `coverage` (times the clip) with a device-space paint.
    fn fill_coverage(&mut self, mut coverage: Coverage, rule: tiny_skia::FillRule, paint: &tiny_skia::Paint<'_>) {
        let (x0, y0, x1, y1) = coverage.bounds();
        let w = self.pixels.width();
        self.ensure_scratch();
        let Some(scratch) = self.scratch.as_mut() else {
            return;
        };
        let stride = w as usize;
        let region = |y: i32| (y as usize * stride + x0 as usize)..(y as usize * stride + x1 as usize);
        if coverage.write(rule, scratch.data_mut(), stride) {
            if let Some(clip) = &self.state.clip {
                for y in y0..y1 {
                    let r = region(y);
                    for (s, c) in scratch.data_mut()[r.clone()].iter_mut().zip(&clip.data()[r]) {
                        *s = ((*s as u32 * *c as u32 + 127) / 255) as u8;
                    }
                }
            }
            blend_covered(&mut self.pixels.as_mut(), scratch, (x0, y0, x1, y1), paint);
        }
        for y in y0..y1 {
            scratch.data_mut()[region(y)].fill(0);
        }
    }

    /// Paints a glyph mask (device px) with a device-space paint, through the clip.
    #[cfg(feature = "text")]
    fn fill_mask(&mut self, m: &bake_text::GlyphMask, paint: &tiny_skia::Paint<'_>) {
        let (w, h) = (self.pixels.width() as i32, self.pixels.height() as i32);
        let (x0, y0) = (m.left.max(0), m.top.max(0));
        let (x1, y1) = ((m.left + m.width as i32).min(w), (m.top + m.height as i32).min(h));
        if x0 >= x1 || y0 >= y1 {
            return;
        }
        self.ensure_scratch();
        let Some(scratch) = self.scratch.as_mut() else { return };
        let stride = w as usize;
        for y in y0..y1 {
            for x in x0..x1 {
                let v = m.coverage[((y - m.top) as u32 * m.width + (x - m.left) as u32) as usize];
                let c = self.state.clip.as_ref().map_or(255, |c| c.data()[y as usize * stride + x as usize]);
                scratch.data_mut()[y as usize * stride + x as usize] = ((v as u32 * c as u32 + 127) / 255) as u8;
            }
        }
        blend_covered(&mut self.pixels.as_mut(), scratch, (x0, y0, x1, y1), paint);
        for y in y0..y1 {
            scratch.data_mut()[y as usize * stride + x0 as usize..y as usize * stride + x1 as usize].fill(0);
        }
    }

    /// Intersects the clip with coverage.
    fn clip_coverage(&mut self, coverage: Option<Coverage>, rule: tiny_skia::FillRule) {
        let (w, h) = (self.pixels.width(), self.pixels.height());
        let Some(mut mask) = Mask::new(w, h) else { return };
        if let Some(mut coverage) = coverage {
            coverage.write(rule, mask.data_mut(), w as usize);
        }
        if let Some(clip) = &self.state.clip {
            for (m, c) in mask.data_mut().iter_mut().zip(clip.data()) {
                *m = ((*m as u32 * *c as u32 + 127) / 255) as u8;
            }
        }
        self.state.clip = Some(Arc::new(mask));
    }

    fn device_paint(&self, paint: &Paint<'_>) -> Option<tiny_skia::Paint<'static>> {
        let mut shader = shader(paint)?;
        shader.transform(self.state.transform);
        Some(tiny_skia::Paint {
            shader,
            anti_alias: false,
            ..tiny_skia::Paint::default()
        })
    }

    /// The pixels (layers still open are dropped).
    pub fn finish(mut self) -> Surface<'a> {
        if let Some(mask) = self.scratch.take()
            && mask.data().len() <= KEPT_SCRATCH_BYTES
        {
            SCRATCH.set(Some((mask, std::mem::take(&mut self.touched))));
        }
        while let Some(layer) = self.layers.pop() {
            self.pixels = match layer {
                Layer::Group { parent, .. } | Layer::MaskContent { parent } | Layer::MaskShape { parent, .. } => parent,
            };
        }
        self.pixels
    }

    fn blank(&self) -> Surface<'a> {
        Surface::Owned(Pixmap::new(self.pixels.width(), self.pixels.height()).expect("same size as the canvas"))
    }

    fn composite(target: &mut Surface<'_>, layer: &Surface<'_>, opacity: f32) {
        target.as_mut().draw_pixmap(
            0,
            0,
            layer.as_ref(),
            &PixmapPaint {
                opacity,
                blend_mode: BlendMode::SourceOver,
                quality: FilterQuality::Nearest,
            },
            tiny_skia::Transform::identity(),
            None,
        );
    }

    fn intersect(&mut self, path: &tiny_skia::Path, rule: tiny_skia::FillRule) {
        let t = self.state.transform;
        let mask = match self.state.clip.take() {
            Some(shared) => {
                let mut mask = Arc::unwrap_or_clone(shared);
                mask.intersect_path(path, rule, true, t);
                mask
            }
            None => {
                let Some(mut mask) = Mask::new(self.pixels.width(), self.pixels.height()) else {
                    return;
                };
                mask.fill_path(path, rule, true, t);
                mask
            }
        };
        self.state.clip = Some(Arc::new(mask));
    }

    /// Whether every pixel of the canvas lies inside `r` (user space): clipping to it changes
    /// nothing. An `<svg>` drawn into a bitmap of its own box clips to exactly that box, and a
    /// mask of full coverage over it would cost a canvas of bytes to make and a multiplication
    /// by one for every pixel a fill writes.
    fn covers_canvas(&self, r: Rect) -> bool {
        let t = self.state.transform;
        if t.kx != 0.0 || t.ky != 0.0 {
            return false;
        }
        let (x0, x1) = (r.min_x() as f32 * t.sx + t.tx, r.max_x() as f32 * t.sx + t.tx);
        let (y0, y1) = (r.min_y() as f32 * t.sy + t.ty, r.max_y() as f32 * t.sy + t.ty);
        let (w, h) = (self.pixels.width() as f32, self.pixels.height() as f32);
        x0.min(x1) <= 0.0 && y0.min(y1) <= 0.0 && x0.max(x1) >= w && y0.max(y1) >= h
    }

    /// An empty clip (nothing draws until restored).
    fn clip_all(&mut self) {
        self.state.clip = Mask::new(self.pixels.width(), self.pixels.height()).map(Arc::new);
    }
}

/// Blends `paint` through `coverage` (the scratch mask, canvas-sized) over the pixel rectangle
/// (x0, y0, x1, y1). A solid color (nearly every SVG fill and stroke) is blended here with the
/// integer arithmetic of tiny-skia's lowp pipeline (`uniform_color`, `mask_u8`, `source_over`,
/// `div255(v) = (v + 255) >> 8`), so the pixels are the pipeline's, and only where the coverage
/// is not zero: a path's bounding box is mostly empty for strokes and outlines, and a pixel of
/// zero coverage keeps its value through source-over anyway. Other shaders go through the
/// pipeline over the rectangle.
fn blend_covered(pixels: &mut PixmapMut<'_>, coverage: &Mask, (x0, y0, x1, y1): (i32, i32, i32, i32), paint: &tiny_skia::Paint<'_>) {
    blend_rows(pixels, coverage, (y0..y1).map(|y| (y, x0, x1)), (x0, y0, x1, y1), paint);
}

/// [`blend_covered`] over row spans `(y, x0, x1)` that hold all the non-zero coverage within
/// `bounds` (the pipeline, for other shaders, blends the whole of `bounds`).
fn blend_rows(pixels: &mut PixmapMut<'_>, coverage: &Mask, rows: impl Iterator<Item = (i32, i32, i32)>, (x0, y0, x1, y1): (i32, i32, i32, i32), paint: &tiny_skia::Paint<'_>) {
    let solid = match (&paint.shader, paint.blend_mode) {
        (Shader::SolidColor(c), BlendMode::SourceOver) if !paint.force_hq_pipeline => Some(c.premultiply()),
        _ => None,
    };
    let Some(c) = solid else {
        if let Some(rect) = tiny_skia::Rect::from_ltrb(x0 as f32, y0 as f32, x1 as f32, y1 as f32) {
            pixels.fill_rect(rect, paint, tiny_skia::Transform::identity(), Some(coverage));
        }
        return;
    };
    // `push_uniform_color`: [0, 255] in a 16-bit lane.
    let lane = |v: f32| (v * 255.0 + 0.5) as u16;
    let src = [lane(c.red()), lane(c.green()), lane(c.blue()), lane(c.alpha())];
    let div255 = |v: u16| (v + 255) >> 8;
    // The source under each coverage, made the first time that coverage comes up (0: not yet,
    // or a source that is zero, which is cheap to make again). Over a transparent pixel it is
    // the result: the pixel's share below is zero.
    let mut scaled = [0u32; 256];
    let mut blend = |m: u8, p: &mut [u8]| {
        if m == 0 {
            return;
        }
        let mut s = scaled[m as usize];
        if s == 0 {
            let m = m as u16;
            s = u32::from_le_bytes([div255(src[0] * m) as u8, div255(src[1] * m) as u8, div255(src[2] * m) as u8, div255(src[3] * m) as u8]);
            scaled[m as usize] = s;
        }
        let s = s.to_le_bytes();
        if p == [0; 4] {
            p.copy_from_slice(&s);
        } else {
            let inv = 255 - s[3] as u16;
            for k in 0..4 {
                p[k] = (s[k] as u16 + div255(p[k] as u16 * inv)) as u8;
            }
        }
    };
    let stride = coverage.width() as usize;
    let cov = coverage.data();
    let dst = pixels.data_mut();
    for (y, a, b) in rows {
        let (from, to) = (y as usize * stride + a as usize, y as usize * stride + b as usize);
        // Eight pixels at a time, skipping those with no coverage.
        let mut cov = cov[from..to].chunks_exact(8);
        let mut out = dst[4 * from..4 * to].chunks_exact_mut(32);
        for (c, d) in (&mut cov).zip(&mut out) {
            if u64::from_ne_bytes(c.try_into().unwrap()) != 0 {
                for (&m, p) in c.iter().zip(d.chunks_exact_mut(4)) {
                    blend(m, p);
                }
            }
        }
        for (&m, p) in cov.remainder().iter().zip(out.into_remainder().chunks_exact_mut(4)) {
            blend(m, p);
        }
    }
}

fn skia_transform(t: Transform) -> tiny_skia::Transform {
    tiny_skia::Transform::from_row(
        t.a as f32,
        t.b as f32,
        t.c as f32,
        t.d as f32,
        t.tx as f32,
        t.ty as f32,
    )
}

fn skia_rule(rule: FillRule) -> tiny_skia::FillRule {
    match rule {
        FillRule::Winding => tiny_skia::FillRule::Winding,
        FillRule::EvenOdd => tiny_skia::FillRule::EvenOdd,
    }
}

fn skia_color(c: SvgRgba) -> Color {
    let f = |v: f64| if v.is_nan() { 0.0 } else { v.clamp(0.0, 1.0) as f32 };
    Color::from_rgba(f(c.r), f(c.g), f(c.b), f(c.a)).unwrap_or(Color::TRANSPARENT)
}

/// The bounds of a path's points (a hull of its curves).
fn hull(path: &Path) -> Option<(f64, f64, f64, f64)> {
    let mut b = (f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY);
    let mut add = |p: crate::Point| {
        b = (b.0.min(p.x), b.1.min(p.y), b.2.max(p.x), b.3.max(p.y));
    };
    for &c in path.commands() {
        match c {
            PathCommand::MoveTo(p) | PathCommand::LineTo(p) => add(p),
            PathCommand::QuadTo { control, end } | PathCommand::ConicTo { control, end, .. } => {
                add(control);
                add(end);
            }
            PathCommand::CubicTo { control1, control2, end } => {
                add(control1);
                add(control2);
                add(end);
            }
            PathCommand::Close => {}
        }
    }
    (b.0 <= b.2).then_some(b)
}

/// Whether [`skia_path_tol`] makes a path of `path` without its conic step: it starts with a
/// move, has a segment, and every point is finite as `f32` with finite bounds. tiny-skia makes
/// no path of moves alone or of points that are not. Conics answer no (the step makes points).
fn tiny_skia_takes(path: &Path) -> bool {
    let ok = |p: &crate::Point| p.x.abs() < 1e30 && p.y.abs() < 1e30;
    let commands = path.commands();
    matches!(commands.first(), Some(PathCommand::MoveTo(_)))
        && commands.iter().any(|c| matches!(c, PathCommand::LineTo(_) | PathCommand::QuadTo { .. } | PathCommand::CubicTo { .. }))
        && commands.iter().all(|c| match c {
            PathCommand::MoveTo(p) | PathCommand::LineTo(p) => ok(p),
            PathCommand::QuadTo { control, end } => ok(control) && ok(end),
            PathCommand::CubicTo { control1, control2, end } => ok(control1) && ok(control2) && ok(end),
            PathCommand::ConicTo { .. } => false,
            PathCommand::Close => true,
        })
}

/// A tiny-skia path; conics become quadratics within `tolerance` (user units).
fn skia_path_tol(path: &Path, tolerance: f64) -> Option<tiny_skia::Path> {
    let quads;
    let path = if path.commands().iter().any(|c| matches!(c, PathCommand::ConicTo { .. })) {
        quads = path.conics_to_quads(tolerance);
        &quads
    } else {
        path
    };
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
            PathCommand::ConicTo { .. } => unreachable!("converted above"),
            PathCommand::Close => b.close(),
        }
    }
    b.finish()
}

fn shader(paint: &Paint<'_>) -> Option<Shader<'static>> {
    match paint {
        Paint::Color(c) => Some(Shader::SolidColor(skia_color(*c))),
        Paint::Gradient(g) => gradient_shader(g),
    }
}

fn gradient_shader(g: &Gradient) -> Option<Shader<'static>> {
    let stops: Vec<_> = g
        .stops
        .iter()
        .map(|s| tiny_skia::GradientStop::new(s.offset as f32, skia_color(s.color)))
        .collect();
    let mode = match g.spread {
        SpreadMethod::Pad => SpreadMode::Pad,
        SpreadMethod::Reflect => SpreadMode::Reflect,
        SpreadMethod::Repeat => SpreadMode::Repeat,
    };
    let t = skia_transform(g.transform);
    let pt = |x: f64, y: f64| tiny_skia::Point::from_xy(x as f32, y as f32);
    match g.kind {
        GradientKind::Linear { x1, y1, x2, y2 } => {
            tiny_skia::LinearGradient::new(pt(x1, y1), pt(x2, y2), stops, mode, t)
        }
        GradientKind::Radial { cx, cy, r, fx, fy } => {
            tiny_skia::RadialGradient::new(pt(fx, fy), pt(cx, cy), r as f32, stops, mode, t)
        }
    }
}

impl SvgCanvas for RasterCanvas<'_> {
    fn save(&mut self) {
        self.saved.push(self.state.clone());
    }

    fn restore(&mut self) {
        if let Some(state) = self.saved.pop() {
            self.state = state;
        }
    }

    fn clip(&mut self, r: Rect) {
        if self.covers_canvas(r) {
            return;
        }
        match tiny_skia::Rect::from_xywh(
            r.min_x() as f32,
            r.min_y() as f32,
            r.size().width.abs() as f32,
            r.size().height.abs() as f32,
        ) {
            Some(rect) => self.intersect(&PathBuilder::from_rect(rect), tiny_skia::FillRule::Winding),
            None => self.clip_all(),
        }
    }

    fn clip_path(&mut self, path: &Path, rule: FillRule) {
        // Chromium clips with the same analytic coverage it fills with.
        let device = path.transformed(self.device());
        let coverage = self.svg_coverage(&device);
        self.clip_coverage(coverage, skia_rule(rule));
    }

    fn concatenate(&mut self, t: Transform) {
        self.state.transform = self.state.transform.pre_concat(skia_transform(t));
    }

    fn begin_layer(&mut self, opacity: f64) {
        self.save();
        let layer = self.blank();
        let parent = std::mem::replace(&mut self.pixels, layer);
        self.layers.push(Layer::Group {
            parent,
            opacity: opacity as f32,
        });
    }

    fn end_layer(&mut self) {
        if let Some(Layer::Group { parent, opacity }) = self.layers.pop() {
            let layer = std::mem::replace(&mut self.pixels, parent);
            Self::composite(&mut self.pixels, &layer, opacity);
            self.restore();
        }
    }

    fn begin_mask(&mut self) {
        self.save();
        let layer = self.blank();
        let parent = std::mem::replace(&mut self.pixels, layer);
        self.layers.push(Layer::MaskContent { parent });
    }

    fn mask_content(&mut self, kind: MaskKind) {
        if let Some(Layer::MaskContent { parent }) = self.layers.pop() {
            let layer = self.blank();
            let content = std::mem::replace(&mut self.pixels, layer);
            self.layers.push(Layer::MaskShape { parent, content, kind });
        }
    }

    fn end_mask(&mut self) {
        match self.layers.pop() {
            Some(Layer::MaskShape { parent, mut content, kind }) => {
                let shape = std::mem::replace(&mut self.pixels, parent);
                let mask = Mask::from_pixmap(
                    shape.as_ref(),
                    match kind {
                        MaskKind::Luminance => MaskType::Luminance,
                        MaskKind::Alpha => MaskType::Alpha,
                    },
                );
                content.as_mut().apply_mask(&mask);
                Self::composite(&mut self.pixels, &content, 1.0);
                self.restore();
            }
            // No mask content: nothing shows.
            Some(Layer::MaskContent { parent }) => {
                self.pixels = parent;
                self.restore();
            }
            Some(other) => self.layers.push(other),
            None => {}
        }
    }

    fn fill(&mut self, path: &Path, paint: &Paint<'_>, rule: FillRule) {
        // Skia's drawPath: the path in device space, analytic AA (`skia::aaa`).
        let mut device = path.to_skia();
        device.fill = match rule {
            FillRule::Winding => crate::skia::FillType::Winding,
            FillRule::EvenOdd => crate::skia::FillType::EvenOdd,
        };
        device.transform(&self.skia_matrix());
        let Some(paint) = self.device_paint(paint) else { return };
        self.fill_device(&device, &paint);
    }

    fn fill_text(&mut self, glyphs: &crate::TextGlyphs, outline: &Path, paint: &Paint<'_>) {
        #[cfg(feature = "text")]
        {
            let t = self.state.transform;
            // Chromium's glyph masks for solid text under an axis-aligned uniform scale.
            if let Paint::Color(c) = paint
                && t.kx == 0.0
                && t.ky == 0.0
                && t.sx > 0.0
                && (t.sx - t.sy).abs() < 1e-4
                && let Some(masks) = glyphs.masks(self.device().apply(glyphs.origin), t.sx as f64, *c)
            {
                if let Some(paint) = self.device_paint(paint) {
                    for m in masks {
                        self.fill_mask(&m, &paint);
                    }
                }
                return;
            }
        }
        let _ = glyphs;
        self.fill(outline, paint, FillRule::Winding);
    }

    fn fill_rect(&mut self, r: Rect, paint: &Paint<'_>) {
        let t = self.state.transform;
        if t.kx != 0.0 || t.ky != 0.0 {
            return self.fill(&rect_path(r), paint, FillRule::Winding);
        }
        // Skia's drawRect: exact area, no quarter-pixel snapping.
        let d = self.device();
        let (a, b) = (d.apply(crate::Point::new(r.min_x(), r.min_y())), d.apply(crate::Point::new(r.max_x(), r.max_y())));
        let (l, rt) = (a.x.min(b.x), a.x.max(b.x));
        let (tp, bt) = (a.y.min(b.y), a.y.max(b.y));
        let (Some((x0, y0, x1, y1)), Some(paint)) = (self.pixel_bounds((l, tp, rt, bt)), self.device_paint(paint)) else {
            return;
        };
        self.fill_coverage(Coverage::rect(x0, y0, x1, y1, (l, tp, rt, bt)), tiny_skia::FillRule::Winding, &paint);
    }

    fn stroke(&mut self, path: &Path, paint: &Paint<'_>, style: &StrokeStyle) {
        let src = path.to_skia();
        let t = self.state.transform;
        let res_scale = {
            // SkMatrixPriv::ComputeResScaleForStroking
            let sx = (t.sx * t.sx + t.ky * t.ky).sqrt();
            let sy = (t.kx * t.kx + t.sy * t.sy).sqrt();
            let s = sx.max(sy);
            if s.is_finite() && s > 0.0 { s } else { 1.0 }
        };
        // A plain stroke goes to the Skia port without the tiny-skia path the others use, when
        // that path would be there (it decides below whether to draw at all).
        if style.dash_array.is_empty() && style.width as f32 * res_scale > 1.0 && tiny_skia_takes(path) {
            self.stroke_outline(&src, paint, style, res_scale);
            return;
        }
        // Dashed and hairline strokes still go through tiny-skia's stroker (one cubic per conic,
        // its dasher), filled with the approximate coverage of coverage.rs; plain strokes use
        // the Skia port (`stroke_outline`).
        let Some(path) = skia_path_tol(&path.conics_to_cubics(), 0.25) else {
            return;
        };
        let dash = if style.dash_array.is_empty() {
            None
        } else {
            StrokeDash::new(
                style.dash_array.iter().map(|&p| p as f32).collect(),
                style.dash_phase as f32,
            )
        };
        let stroke = Stroke {
            width: style.width as f32,
            miter_limit: style.miter_limit as f32,
            line_cap: match style.line_cap {
                LineCap::Butt => tiny_skia::LineCap::Butt,
                LineCap::Round => tiny_skia::LineCap::Round,
                LineCap::Square => tiny_skia::LineCap::Square,
            },
            line_join: match style.line_join {
                LineJoin::Miter => tiny_skia::LineJoin::Miter,
                LineJoin::Round => tiny_skia::LineJoin::Round,
                LineJoin::Bevel => tiny_skia::LineJoin::Bevel,
            },
            dash: None,
        };
        if style.width as f32 * res_scale <= 1.0 {
            // Up to one device pixel wide: Skia's modulated hairline (`SkTreatAsHairline`,
            // `len0 <= 1.0 && len1 <= 1.0`, ported in tiny-skia).
            let Some(shader) = shader(paint) else { return };
            let paint = tiny_skia::Paint {
                shader,
                anti_alias: true,
                ..tiny_skia::Paint::default()
            };
            let stroke = Stroke { dash, ..stroke };
            self.pixels.as_mut().stroke_path(&path, &paint, &stroke, t, self.state.clip.as_deref());
            return;
        }
        if dash.is_none() {
            self.stroke_outline(&src, paint, style, res_scale);
            return;
        }
        let dashed;
        let path = match &dash {
            Some(d) => match path.dash(d, res_scale) {
                Some(p) => {
                    dashed = p;
                    &dashed
                }
                None => return,
            },
            None => &path,
        };
        let Some(outline) = path.stroke(&stroke, res_scale).and_then(|p| p.transform(t)) else {
            return;
        };
        let (Some(coverage), Some(paint)) = (self.skia_coverage(&outline), self.device_paint(paint)) else {
            return;
        };
        self.fill_coverage(coverage, tiny_skia::FillRule::Winding, &paint);
    }

}

#[cfg(test)]
mod tests {
    use super::*;

    /// `clip` leaves out a clip the whole canvas lies inside. The mask it made for one before
    /// was full coverage on every pixel, so nothing it drew through it changed.
    #[test]
    fn a_clip_over_the_whole_canvas_is_full_coverage() {
        let cases = [
            // An <svg> in a bitmap of its own box, at 3x and at 2x.
            (288, 96, Transform::new(3.0, 0.0, 0.0, 3.0, 0.0, 0.0), Rect::new(0.0, 0.0, 96.0, 32.0)),
            (192, 64, Transform::new(2.0, 0.0, 0.0, 2.0, 0.0, 0.0), Rect::new(0.0, 0.0, 96.0, 32.0)),
            // A box past the canvas on every side, off the pixel grid, and one flipped.
            (200, 70, Transform::new(2.0, 0.0, 0.0, 2.0, -0.375, -1.25), Rect::new(0.0, 0.0, 101.0, 36.0)),
            (90, 30, Transform::new(-1.0, 0.0, 0.0, 1.0, 90.0, 0.0), Rect::new(0.0, 0.0, 90.0, 30.0)),
        ];
        for (w, h, t, r) in cases {
            let mut canvas = RasterCanvas::new(w, h, t).unwrap();
            assert!(canvas.covers_canvas(r), "{w}x{h} {r:?}");
            let rect = tiny_skia::Rect::from_xywh(r.min_x() as f32, r.min_y() as f32, r.width.abs() as f32, r.height.abs() as f32).unwrap();
            canvas.intersect(&PathBuilder::from_rect(rect), tiny_skia::FillRule::Winding);
            let mask = canvas.state.clip.take().unwrap();
            assert!(mask.data().iter().all(|&c| c == 255), "{w}x{h} {r:?}: the mask clips a pixel");
        }
        // A pixel of the canvas outside the box, or a box that is not upright: a mask as before.
        let canvas = RasterCanvas::new(288, 96, Transform::new(3.0, 0.0, 0.0, 3.0, 0.0, 0.0)).unwrap();
        assert!(!canvas.covers_canvas(Rect::new(0.0, 0.0, 95.9, 32.0)));
        assert!(!canvas.covers_canvas(Rect::new(0.1, 0.0, 96.0, 32.0)));
        assert!(!canvas.covers_canvas(Rect::new(0.0, 0.0, 96.0, 31.0)));
        let turned = RasterCanvas::new(96, 96, Transform::new(0.0, 1.0, -1.0, 0.0, 96.0, 0.0)).unwrap();
        assert!(!turned.covers_canvas(Rect::new(0.0, 0.0, 96.0, 96.0)));
    }

    fn pixels(canvas: RasterCanvas<'_>) -> Vec<u8> {
        match canvas.finish() {
            Surface::Owned(p) => p.data().to_vec(),
            Surface::Borrowed { .. } => unreachable!(),
        }
    }

    /// A plain stroke draws as before it went past the tiny-skia path: nothing for moves alone
    /// or a point too far for `f32` (no tiny-skia path), nor for a far point within it (the
    /// Skia port), and a dot or a line for the rest.
    #[test]
    fn plain_strokes_draw_what_tiny_skia_takes() {
        let style = StrokeStyle { width: 4.0, line_cap: LineCap::Round, line_join: LineJoin::Round, miter_limit: 4.0, dash_array: Vec::new(), dash_phase: 0.0 };
        let draw = |d: &str| {
            let mut canvas = RasterCanvas::new(40, 40, Transform::new(1.0, 0.0, 0.0, 1.0, 0.0, 0.0)).unwrap();
            canvas.stroke(&crate::parse_path(d).unwrap(), &Paint::Color(SvgRgba::new(0.0, 0.0, 0.0, 1.0)), &style);
            pixels(canvas)
        };
        let alpha = |d: &[u8], x: usize, y: usize| d[(y * 40 + x) * 4 + 3];
        for d in ["M10 10", "M10 10 M20 20", "M10 10 L1e39 10", "M10 10 L1e35 10"] {
            assert!(draw(d).iter().all(|&b| b == 0), "{d}");
        }
        let dot = draw("M10 10 L10 10");
        assert_eq!((dot.iter().filter(|&&b| b != 0).count(), alpha(&dot, 10, 10)), (16, 255));
        let line = draw("M10 10 L30 10");
        assert_eq!((line.iter().filter(|&&b| b != 0).count(), alpha(&line, 30, 10)), (96, 255));
    }

    /// A translucent colour over a pixel already drawn: the source under its coverage plus
    /// the pixel times one less the source's alpha, each in [0, 255] lanes.
    #[test]
    fn translucent_fills_blend_over_the_pixel() {
        let mut canvas = RasterCanvas::new(4, 4, Transform::new(1.0, 0.0, 0.0, 1.0, 0.0, 0.0)).unwrap();
        canvas.fill_rect(Rect::new(0.0, 0.0, 4.0, 4.0), &Paint::Color(SvgRgba::new(1.0, 0.0, 0.0, 0.5)));
        canvas.fill_rect(Rect::new(0.0, 0.0, 4.0, 4.0), &Paint::Color(SvgRgba::new(0.0, 0.0, 1.0, 0.5)));
        let data = pixels(canvas);
        // Half red premultiplied is 128 in its lane; under full coverage (128 * 255 + 255) >> 8
        // is 128. Half blue over it keeps (128 * 127 + 255) >> 8, 64, of the red and alpha.
        assert_eq!(data[(4 + 1) * 4..(4 + 1) * 4 + 4], [64, 0, 128, 192]);
    }

    /// A clip inside the canvas still clips, and one over it changes nothing drawn after it.
    #[test]
    fn clips_inside_the_canvas_still_clip() {
        let draw = |clip: Option<Rect>| {
            let mut canvas = RasterCanvas::new(40, 40, Transform::new(2.0, 0.0, 0.0, 2.0, 0.0, 0.0)).unwrap();
            if let Some(r) = clip {
                canvas.clip(r);
            }
            canvas.fill_rect(Rect::new(2.5, 2.5, 15.0, 15.0), &Paint::Color(SvgRgba::new(1.0, 0.0, 0.0, 1.0)));
            match canvas.finish() {
                Surface::Owned(p) => p.data().to_vec(),
                Surface::Borrowed { .. } => unreachable!(),
            }
        };
        let free = draw(None);
        assert!(draw(Some(Rect::new(0.0, 0.0, 20.0, 20.0))) == free);
        let clipped = draw(Some(Rect::new(0.0, 0.0, 10.0, 20.0)));
        assert!(clipped != free);
        let px = |d: &[u8], x: usize, y: usize| d[(y * 40 + x) * 4 + 3];
        assert_eq!((px(&clipped, 10, 20), px(&clipped, 30, 20)), (255, 0));
        assert_eq!(px(&free, 30, 20), 255);
    }

    /// A stroke of exactly 1.0 device pixel (e.g. a 24x24 Lucide icon with `stroke-width="2"`
    /// scaled to 12x12 at 1x) takes Skia's antialiased hairline path (`SkTreatAsHairline`,
    /// `<= 1.0`), matching Chromium on 45-degree diagonals instead of widening to sqrt(2) px.
    #[test]
    fn unit_device_stroke_uses_hairline_path() {
        let mut canvas = RasterCanvas::new(12, 12, Transform::new(0.5, 0.0, 0.0, 0.5, 0.0, 0.0)).unwrap();
        let style = StrokeStyle {
            width: 2.0,
            line_cap: LineCap::Round,
            line_join: LineJoin::Round,
            miter_limit: 4.0,
            dash_array: Vec::new(),
            dash_phase: 0.0,
        };
        let path = crate::parse_path("M2 2 L22 22").unwrap();
        canvas.stroke(&path, &Paint::Color(SvgRgba::new(0.0, 0.0, 0.0, 1.0)), &style);
        let data = pixels(canvas);
        let alpha = |x: usize, y: usize| data[(y * 12 + x) * 4 + 3];
        // Center pixel on the 45-degree diagonal is fully covered; adjacent off-diagonal
        // pixels stay completely clear under hairline AA (whereas a 1px outline bleeds ~30+).
        assert!(alpha(6, 6) >= 240, "center alpha was {}", alpha(6, 6));
        assert_eq!(alpha(5, 6), 0, "off-diagonal pixel should stay clear under hairline AA");
        assert_eq!(alpha(6, 5), 0, "off-diagonal pixel should stay clear under hairline AA");
    }
}
