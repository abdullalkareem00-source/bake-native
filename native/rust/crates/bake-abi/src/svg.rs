//! The Apple host's SVG path (`bake_svg.h`): bake-svg parses inline SVG and either
//! rasterizes it with the shared tiny-skia rasterizer (`bake_svg_rasterize`: the same
//! pixels as every other platform) or draws it into a recorder (`bake_svg_record`).
//!
//! Command list (`bake_svg.h` documents the same layout):
//!
//! | op | operands |
//! | --- | --- |
//! | 0 save, 1 restore, 5 end layer | |
//! | 2 clip | x y w h |
//! | 3 concat | a b c d tx ty |
//! | 4 layer | opacity |
//! | 6 fill | r g b a, rule (0 nonzero, 1 even-odd), path |
//! | 7 stroke | r g b a, width, cap, join, miter, dash phase, dash count, dashes…, path |
//! | 8 clip path | rule, path |
//! | 9 begin mask, 11 end mask | |
//! | 10 mask content | kind (0 luminance, 1 alpha) |
//! | 12 gradient fill | gradient, rule, path |
//! | 13 gradient stroke | gradient, width, cap, join, miter, dash phase, dash count, dashes…, path |
//!
//! A path is its command count, then per command `0 x y` move, `1 x y` line, `2 cx cy x y` quad,
//! `3 c1x c1y c2x c2y x y` cubic, `4` close. A gradient is `0 x1 y1 x2 y2` (linear) or
//! `1 cx cy r fx fy` (radial, focal radius 0), then spread (0 pad, 1 reflect, 2 repeat), the
//! gradient-to-user transform `a b c d tx ty`, the stop count and per stop `offset r g b a`.

use bake_svg::{
    FillRule, Gradient, GradientKind, LineCap, LineJoin, MaskKind, Paint, Path, PathCommand, Rect,
    Size, SpreadMethod, StrokeStyle, SvgCanvas, SvgElement, SvgRgba, Transform,
};

/// A parsed SVG subtree plus the last recording (`bake_svg *`).
pub struct BakeSvg {
    element: SvgElement,
    out: Vec<f64>,
    /// The aux it was parsed from: its key in the raster cache (`bake_svg::rasterize_into_cached`).
    /// None for an SVG document (an image), which its image cache keeps drawn.
    source: Option<Box<[u8]>>,
}

impl BakeSvg {
    pub fn parse(aux: &str) -> Option<Self> {
        Some(Self {
            element: SvgElement::from_aux_tree(aux)?,
            out: Vec::new(),
            source: Some(aux.as_bytes().into()),
        })
    }

    /// Records the subtree drawn into a `w` x `h` box with `currentColor` = `color`.
    pub fn record(&mut self, w: f64, h: f64, color: SvgRgba) -> &[f64] {
        let mut rec = Recorder {
            out: std::mem::take(&mut self.out),
        };
        rec.out.clear();
        bake_svg::draw(&self.element, &mut rec, Size::new(w, h), color);
        self.out = rec.out;
        &self.out
    }
}

struct Recorder {
    out: Vec<f64>,
}

impl Recorder {
    fn color(&mut self, c: SvgRgba) {
        self.out.extend([c.r, c.g, c.b, c.a]);
    }

    fn gradient(&mut self, g: &Gradient) {
        match g.kind {
            GradientKind::Linear { x1, y1, x2, y2 } => self.out.extend([0.0, x1, y1, x2, y2]),
            GradientKind::Radial { cx, cy, r, fx, fy } => self.out.extend([1.0, cx, cy, r, fx, fy]),
        }
        self.out.push(match g.spread {
            SpreadMethod::Pad => 0.0,
            SpreadMethod::Reflect => 1.0,
            SpreadMethod::Repeat => 2.0,
        });
        let t = g.transform;
        self.out.extend([t.a, t.b, t.c, t.d, t.tx, t.ty]);
        self.out.push(g.stops.len() as f64);
        for s in &g.stops {
            self.out.push(s.offset);
            self.color(s.color);
        }
    }

    fn stroke_style(&mut self, s: &StrokeStyle) {
        let cap = match s.line_cap {
            LineCap::Butt => 0.0,
            LineCap::Round => 1.0,
            LineCap::Square => 2.0,
        };
        let join = match s.line_join {
            LineJoin::Miter => 0.0,
            LineJoin::Round => 1.0,
            LineJoin::Bevel => 2.0,
        };
        self.out.extend([s.width, cap, join, s.miter_limit, s.dash_phase, s.dash_array.len() as f64]);
        self.out.extend_from_slice(&s.dash_array);
    }

    fn path(&mut self, p: &Path) {
        // Conics (arcs, ovals, rounded rects) as quadratics: CoreGraphics / Canvas have none.
        let p = &p.conics_to_quads(0.05);
        self.out.push(p.commands().len() as f64);
        for c in p.commands() {
            match *c {
                PathCommand::MoveTo(p) => self.out.extend([0.0, p.x, p.y]),
                PathCommand::LineTo(p) => self.out.extend([1.0, p.x, p.y]),
                PathCommand::QuadTo { control, end } => {
                    self.out.extend([2.0, control.x, control.y, end.x, end.y])
                }
                PathCommand::CubicTo {
                    control1,
                    control2,
                    end,
                } => self.out.extend([
                    3.0, control1.x, control1.y, control2.x, control2.y, end.x, end.y,
                ]),
                PathCommand::ConicTo { .. } => unreachable!("converted to quadratics"),
                PathCommand::Close => self.out.push(4.0),
            }
        }
    }
}

impl SvgCanvas for Recorder {
    fn save(&mut self) {
        self.out.push(0.0);
    }
    fn restore(&mut self) {
        self.out.push(1.0);
    }
    fn clip(&mut self, r: Rect) {
        self.out.extend([2.0, r.x, r.y, r.width, r.height]);
    }
    fn concatenate(&mut self, t: Transform) {
        self.out.extend([3.0, t.a, t.b, t.c, t.d, t.tx, t.ty]);
    }
    fn begin_layer(&mut self, opacity: f64) {
        self.out.extend([4.0, opacity]);
    }
    fn end_layer(&mut self) {
        self.out.push(5.0);
    }
    fn clip_path(&mut self, path: &Path, rule: FillRule) {
        self.out.extend([8.0, if rule == FillRule::EvenOdd { 1.0 } else { 0.0 }]);
        self.path(path);
    }
    fn begin_mask(&mut self) {
        self.out.push(9.0);
    }
    fn mask_content(&mut self, kind: MaskKind) {
        self.out.extend([10.0, if kind == MaskKind::Alpha { 1.0 } else { 0.0 }]);
    }
    fn end_mask(&mut self) {
        self.out.push(11.0);
    }
    fn fill(&mut self, path: &Path, paint: &Paint<'_>, rule: FillRule) {
        match paint {
            Paint::Color(c) => {
                self.out.push(6.0);
                self.color(*c);
            }
            Paint::Gradient(g) => {
                self.out.push(12.0);
                self.gradient(g);
            }
        }
        self.out.push(if rule == FillRule::EvenOdd { 1.0 } else { 0.0 });
        self.path(path);
    }
    fn stroke(&mut self, path: &Path, paint: &Paint<'_>, s: &StrokeStyle) {
        match paint {
            Paint::Color(c) => {
                self.out.push(7.0);
                self.color(*c);
            }
            Paint::Gradient(g) => {
                self.out.push(13.0);
                self.gradient(g);
            }
        }
        self.stroke_style(s);
        self.path(path);
    }
}

/// Parses `len` bytes of UTF-8 aux (the core's element tree). Null when it is not one.
///
/// # Safety
/// `aux` points to `len` readable bytes (or `len` is 0).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn bake_svg_parse(aux: *const u8, len: usize) -> *mut BakeSvg {
    if aux.is_null() || len == 0 {
        return std::ptr::null_mut();
    }
    let bytes = unsafe { std::slice::from_raw_parts(aux, len) };
    std::str::from_utf8(bytes)
        .ok()
        .and_then(BakeSvg::parse)
        .map_or(std::ptr::null_mut(), |svg| Box::into_raw(Box::new(svg)))
}

fn svg_natural_size(text: &str) -> Option<(f64, f64)> {
    let start = text.find("<svg")?;
    let end = start + text[start..].find('>')?;
    let tag = &text[start..end];
    let attr = |name: &str| -> Option<String> {
        let mut at = 0;
        while let Some(i) = tag[at..].find(name) {
            let i = at + i;
            at = i + name.len();
            let before = tag[..i].chars().last();
            if !before.is_some_and(|c| c.is_whitespace()) {
                continue;
            }
            let rest = tag[at..].trim_start();
            let Some(rest) = rest.strip_prefix('=') else { continue };
            let rest = rest.trim_start();
            let q = rest.chars().next()?;
            if q != '"' && q != '\'' {
                continue;
            }
            let v = &rest[1..];
            return Some(v[..v.find(q)?].to_owned());
        }
        None
    };
    let px = |v: Option<String>| -> Option<f64> {
        let v = v?;
        let v = v.trim();
        let n = v.strip_suffix("px").unwrap_or(v);
        n.parse::<f64>().ok().filter(|x| x.is_finite() && *x >= 0.0)
    };
    let (w, h) = (px(attr("width")), px(attr("height")));
    let ratio = attr("viewBox").and_then(|vb| {
        let n: Vec<f64> = vb.split([' ', ',']).filter(|s| !s.is_empty()).filter_map(|s| s.parse().ok()).collect();
        (n.len() == 4 && n[2] > 0.0 && n[3] > 0.0).then(|| n[2] / n[3])
    });
    match (w, h, ratio) {
        (Some(w), Some(h), _) => Some((w, h)),
        (Some(w), None, Some(r)) => Some((w, w / r)),
        (None, Some(h), Some(r)) => Some((h * r, h)),
        (Some(w), None, None) => Some((w, 150.0)),
        (None, Some(h), None) => Some((300.0, h)),
        (None, None, Some(r)) => Some((300.0, 300.0 / r)),
        (None, None, None) => Some((300.0, 150.0)),
    }
}

/// Parses `len` bytes of an SVG document (an `<img>` / `background-image` source) and
/// writes its natural size (CSS px) to `*w` / `*h`. Null when it is not an SVG document.
/// Record it at the natural size and scale.
///
/// # Safety
/// `xml` points to `len` readable bytes; `w` / `h` are writable (or null).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn bake_svg_parse_document(xml: *const u8, len: usize, w: *mut f64, h: *mut f64) -> *mut BakeSvg {
    if xml.is_null() || len == 0 {
        return std::ptr::null_mut();
    }
    let bytes = unsafe { std::slice::from_raw_parts(xml, len) };
    let Ok(text) = std::str::from_utf8(bytes) else { return std::ptr::null_mut() };
    let (Some(natural), Some(element)) = (svg_natural_size(text), SvgElement::parse(text)) else {
        return std::ptr::null_mut();
    };
    unsafe {
        if !w.is_null() {
            *w = natural.0;
        }
        if !h.is_null() {
            *h = natural.1;
        }
    }
    Box::into_raw(Box::new(BakeSvg { element, out: Vec::new(), source: None }))
}

/// # Safety
/// `svg` came from `bake_svg_parse` (or is null) and is not used afterwards.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn bake_svg_free(svg: *mut BakeSvg) {
    if !svg.is_null() {
        drop(unsafe { Box::from_raw(svg) });
    }
}

/// Records `svg` drawn into a `w` x `h` box (top-left origin, y down) with `currentColor` =
/// `r g b a`. Writes the command list to `*out` (owned by `svg`, valid until the next record or
/// free) and returns its length; 0 when there is nothing to draw.
///
/// # Safety
/// `svg` came from `bake_svg_parse`; `out` is writable. Not reentrant per `svg`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn bake_svg_record(
    svg: *mut BakeSvg,
    w: f64,
    h: f64,
    r: f64,
    g: f64,
    b: f64,
    a: f64,
    out: *mut *const f64,
) -> usize {
    let Some(svg) = (unsafe { svg.as_mut() }) else {
        return 0;
    };
    let cmds = svg.record(w, h, SvgRgba::new(r, g, b, a));
    if !out.is_null() {
        unsafe { *out = cmds.as_ptr() };
    }
    cmds.len()
}

/// Rasterizes `svg` laid out in a `w` x `h` box with the shared rasterizer (the pixels every
/// platform draws): `a b c d tx ty` maps the box's px to device px (the device scale and the
/// box's fractional pixel offset), currentColor is `r g b al`. Writes `width` x `height`
/// premultiplied RGBA8 rows (top to bottom, `width * 4` bytes each) to `out`, drawing straight
/// into it (any previous contents are cleared first). Returns false when nothing was written.
///
/// # Safety
/// `svg` came from `bake_svg_parse` (or is null); `out` has `width * height * 4` writable bytes.
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn bake_svg_rasterize(
    svg: *const BakeSvg,
    w: f64,
    h: f64,
    a: f64,
    b: f64,
    c: f64,
    d: f64,
    tx: f64,
    ty: f64,
    r: f64,
    g: f64,
    bl: f64,
    al: f64,
    width: u32,
    height: u32,
    out: *mut u8,
) -> bool {
    let Some(svg) = (unsafe { svg.as_ref() }) else {
        return false;
    };
    if out.is_null() {
        return false;
    }
    let Some(len) = (width as usize).checked_mul(height as usize).and_then(|n| n.checked_mul(4)) else {
        return false;
    };
    if len == 0 {
        return false;
    }
    // Drawn straight into the caller's buffer (no bitmap of our own, no copy); it starts
    // transparent whatever the caller left in it. An inline SVG drawn before with the same
    // inputs (a list row bound to the same item again) is copied from the raster cache.
    let out = unsafe { std::slice::from_raw_parts_mut(out, len) };
    out.fill(0);
    let (size, transform, color) = (Size::new(w, h), Transform::new(a, b, c, d, tx, ty), SvgRgba::new(r, g, bl, al));
    match &svg.source {
        Some(source) => {
            bake_svg::rasterize_into_cached(source, || Some(&svg.element), size, width, height, transform, color, (0, 0), out)
        }
        None => bake_svg::rasterize_into(&svg.element, size, width, height, transform, color, (0, 0), out),
    }
}

/// Sets the byte budget of the inline SVG raster cache (`bake_svg::set_raster_cache_budget`; 0
/// keeps nothing). The default is `bake_svg::DEFAULT_RASTER_CACHE_BYTES`.
#[unsafe(no_mangle)]
pub extern "C" fn bake_svg_raster_cache_set_budget(bytes: usize) {
    bake_svg::set_raster_cache_budget(bytes);
}

/// Writes the raster cache's budget, bytes held, entries, hits and misses (each pointer may be
/// null).
///
/// # Safety
/// Every non-null pointer is writable.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn bake_svg_raster_cache_stats(
    budget: *mut usize,
    bytes: *mut usize,
    entries: *mut usize,
    hits: *mut u64,
    misses: *mut u64,
) {
    let s = bake_svg::raster_cache_stats();
    unsafe {
        for (p, v) in [(budget, s.budget), (bytes, s.bytes), (entries, s.entries)] {
            if !p.is_null() {
                *p = v;
            }
        }
        for (p, v) in [(hits, s.hits), (misses, s.misses)] {
            if !p.is_null() {
                *p = v;
            }
        }
    }
}

/// Rasterizes a plain CSS box with the shared rasterizer, as the Windows host draws it
/// (`bake_svg::paint_plain_box`: Blink's background and border ring, Skia's analytic AA): a `w` x
/// `h` box (CSS px) with corner radii `radii` (top-left, top-right, bottom-right, bottom-left),
/// border widths `border` (top, right, bottom, left) in `border_color`, over `background`
/// (colors `0xRRGGBBAA`, alpha 0: none). `a b c d tx ty` maps the box's px to bitmap px (the
/// device scale and the box's fractional pixel offset), `ox oy` is the bitmap's top-left pixel
/// in device space. Writes `width` x `height` premultiplied RGBA8 rows (top to bottom,
/// `width * 4` bytes each) to `out`. Returns false when nothing was written.
///
/// # Safety
/// `radii` and `border` point to 4 floats each; `out` has `width * height * 4` writable bytes.
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn bake_box_rasterize(
    w: f64,
    h: f64,
    radii: *const f32,
    border: *const f32,
    border_color: u32,
    background: u32,
    a: f64,
    b: f64,
    c: f64,
    d: f64,
    tx: f64,
    ty: f64,
    ox: i32,
    oy: i32,
    width: u32,
    height: u32,
    out: *mut u8,
) -> bool {
    if out.is_null() || radii.is_null() || border.is_null() {
        return false;
    }
    let radii: [f32; 4] = unsafe { std::ptr::read_unaligned(radii.cast()) };
    let border: [f32; 4] = unsafe { std::ptr::read_unaligned(border.cast()) };
    let Some(mut canvas) = bake_svg::BoxCanvas::new(width, height, Transform::new(a, b, c, d, tx, ty), (ox, oy)) else {
        return false;
    };
    bake_svg::paint_plain_box(&mut canvas, w as f32, h as f32, radii, border, border_color, background);
    if canvas.is_blank() {
        return false;
    }
    let raster = canvas.finish();
    unsafe { std::ptr::copy_nonoverlapping(raster.data.as_ptr(), out, raster.data.len()) };
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A 20 px circle with a 2 px border at 2x: drawn, nearly symmetric, its center the background.
    #[test]
    fn rasterizes_a_round_box() {
        let (w, h) = (40u32, 40u32);
        let mut out = vec![0u8; (w * h * 4) as usize];
        let ok = unsafe {
            bake_box_rasterize(20.0, 20.0, [10.0f32; 4].as_ptr(), [2.0f32; 4].as_ptr(), 0x000000ff, 0xff0000ff,
                              2.0, 0.0, 0.0, 2.0, 0.0, 0.0, 0, 0, w, h, out.as_mut_ptr())
        };
        assert!(ok);
        let px = |x: u32, y: u32| &out[((y * w + x) * 4) as usize..((y * w + x) * 4 + 4) as usize];
        assert_eq!(px(20, 20), &[255, 0, 0, 255]);
        assert_eq!(px(0, 0)[3], 0);
        // Nearly mirror-symmetric (Skia's analytic AA is not exact to the last bit).
        for y in 0..h {
            for x in 0..w {
                let (l, r) = (px(x, y)[3] as i32, px(w - 1 - x, y)[3] as i32);
                assert!((l - r).abs() <= 16, "mirror at {x},{y}: {l} vs {r}");
            }
        }
    }

    #[test]
    fn parses_an_svg_document() {
        let xml = r#"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="16"><rect width="24" height="16" fill="red"/></svg>"#;
        let (mut w, mut h) = (0.0, 0.0);
        let svg = unsafe { bake_svg_parse_document(xml.as_ptr(), xml.len(), &mut w, &mut h) };
        assert!(!svg.is_null());
        assert_eq!((w, h), (24.0, 16.0));
        let mut out = std::ptr::null();
        assert!(unsafe { bake_svg_record(svg, 24.0, 16.0, 0.0, 0.0, 0.0, 1.0, &mut out) } > 0);
        unsafe { bake_svg_free(svg) };
        let bad = "<p>no</p>";
        assert!(unsafe { bake_svg_parse_document(bad.as_ptr(), bad.len(), &mut w, &mut h) }.is_null());
    }

    #[test]
    fn records_the_core_tree() {
        let aux = r#"{"t":"svg","a":{"viewBox":"0 0 10 10"},"c":[{"t":"circle","a":{"cx":5,"cy":5,"r":4,"fill":"currentColor"}}]}"#;
        let svg = unsafe { bake_svg_parse(aux.as_ptr(), aux.len()) };
        assert!(!svg.is_null());
        let mut out = std::ptr::null();
        let n = unsafe { bake_svg_record(svg, 20.0, 20.0, 1.0, 0.0, 0.0, 1.0, &mut out) };
        let cmds = unsafe { std::slice::from_raw_parts(out, n) };
        // save, save (viewport), clip 0 0 20 20, concat scale 2, save (shape), fill red …
        assert_eq!(&cmds[..2], &[0.0, 0.0]);
        assert_eq!(&cmds[2..7], &[2.0, 0.0, 0.0, 20.0, 20.0]);
        assert_eq!(&cmds[7..14], &[3.0, 2.0, 0.0, 0.0, 2.0, 0.0, 0.0]);
        assert_eq!(&cmds[14..21], &[0.0, 6.0, 1.0, 0.0, 0.0, 1.0, 0.0]);
        assert_eq!(&cmds[n - 3..], &[1.0, 1.0, 1.0]);
        unsafe { bake_svg_free(svg) };
    }

    #[test]
    fn records_gradients_clips_and_masks() {
        let aux = r##"{"t":"svg","a":{"viewBox":"0 0 10 10"},"c":[
            {"t":"defs","a":{},"c":[
                {"t":"linearGradient","a":{"id":"g"},"c":[
                    {"t":"stop","a":{"offset":"0","stop-color":"red"},"c":[]},
                    {"t":"stop","a":{"offset":"1","stop-color":"blue"},"c":[]}]},
                {"t":"clipPath","a":{"id":"c"},"c":[{"t":"circle","a":{"cx":"5","cy":"5","r":"4"},"c":[]}]},
                {"t":"mask","a":{"id":"m"},"c":[{"t":"rect","a":{"width":"10","height":"5","fill":"white"},"c":[]}]}]},
            {"t":"rect","a":{"width":"10","height":"10","fill":"url(#g)","clip-path":"url(#c)","mask":"url(#m)"},"c":[]}]}"##;
        let svg = unsafe { bake_svg_parse(aux.as_ptr(), aux.len()) };
        assert!(!svg.is_null());
        let mut out = std::ptr::null();
        let n = unsafe { bake_svg_record(svg, 10.0, 10.0, 0.0, 0.0, 0.0, 1.0, &mut out) };
        let cmds = unsafe { std::slice::from_raw_parts(out, n) };
        for op in [8.0, 9.0, 10.0, 11.0, 12.0] {
            assert!(cmds.contains(&op), "op {op} in {cmds:?}");
        }
        let mut px = vec![0u8; 10 * 10 * 4];
        assert!(unsafe {
            bake_svg_rasterize(svg, 10.0, 10.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 10, 10, px.as_mut_ptr())
        });
        // Inside the clip and the mask's top half: drawn; bottom half: masked out.
        assert_eq!(px[(2 * 10 + 5) * 4 + 3], 255);
        assert_eq!(px[(8 * 10 + 5) * 4 + 3], 0);
        unsafe { bake_svg_free(svg) };
    }

    #[test]
    fn rejects_non_svg() {
        assert!(unsafe { bake_svg_parse(b"nope".as_ptr(), 4) }.is_null());
        assert!(unsafe { bake_svg_parse(std::ptr::null(), 0) }.is_null());
        assert_eq!(
            unsafe {
                bake_svg_record(
                    std::ptr::null_mut(),
                    1.0,
                    1.0,
                    0.0,
                    0.0,
                    0.0,
                    1.0,
                    std::ptr::null_mut(),
                )
            },
            0
        );
    }
}
