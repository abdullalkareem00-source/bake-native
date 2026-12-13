use std::collections::{HashMap, HashSet};
use std::rc::Rc;

use crate::{
    Path, PathCommand, Point, Rect, Size, SvgElement, SvgPaint, SvgRgba, Transform,
    color::clamp,
    css::{self, Declaration, Sheet},
    number::{Scanner, double, number_list, trim_spaces, trim_spaces_and_newlines},
    parse_paint,
    path::parse_path_chromium,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FillRule {
    Winding,
    EvenOdd,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LineCap {
    Butt,
    Round,
    Square,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LineJoin {
    Miter,
    Round,
    Bevel,
}

/// Stroke parameters in user units. An empty dash array means a solid stroke.
#[derive(Clone, Debug, PartialEq)]
pub struct StrokeStyle {
    pub width: f64,
    pub line_cap: LineCap,
    pub line_join: LineJoin,
    pub miter_limit: f64,
    pub dash_array: Vec<f64>,
    pub dash_phase: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SpreadMethod {
    Pad,
    Reflect,
    Repeat,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct GradientStop {
    /// 0...1, ascending.
    pub offset: f64,
    /// `stop-color` with `stop-opacity` and the fill / stroke opacity applied.
    pub color: SvgRgba,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum GradientKind {
    Linear { x1: f64, y1: f64, x2: f64, y2: f64 },
    /// Focal point `(fx, fy)` with radius 0, end circle `(cx, cy, r)` (`r` > 0).
    Radial { cx: f64, cy: f64, r: f64, fx: f64, fy: f64 },
}

/// A gradient paint server, resolved: geometry in gradient space, `transform` from gradient
/// space to the user space of the painted element.
#[derive(Clone, Debug, PartialEq)]
pub struct Gradient {
    pub kind: GradientKind,
    /// Two or more stops.
    pub stops: Vec<GradientStop>,
    pub spread: SpreadMethod,
    pub transform: Transform,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Paint<'a> {
    Color(SvgRgba),
    Gradient(&'a Gradient),
}

/// How the content of a mask becomes coverage.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MaskKind {
    /// Luminance times alpha (`mask-type: luminance`, the default).
    Luminance,
    /// Alpha (`mask-type: alpha`, and clip paths drawn as masks).
    Alpha,
}

/// A top-left-origin, y-down 2D surface with a transform and clip stack.
pub trait SvgCanvas {
    fn save(&mut self);
    fn restore(&mut self);
    /// Intersects the current clip with a rectangle in user coordinates.
    fn clip(&mut self, rect: Rect);
    /// Intersects the current clip with an anti-aliased path in user coordinates.
    fn clip_path(&mut self, path: &Path, rule: FillRule);
    /// Composes `transform` before the current user-to-canvas transform.
    fn concatenate(&mut self, transform: Transform);
    /// Starts a group composited once at the given opacity when ended.
    fn begin_layer(&mut self, opacity: f64);
    fn end_layer(&mut self);
    /// Starts a masked group: what is drawn until [`Self::mask_content`] is the content, what is
    /// drawn after it until [`Self::end_mask`] the mask (each drawn into its own transparent
    /// layer; the transform and clip in effect at `begin_mask` apply to both). The content is
    /// composited once, multiplied by the mask's coverage.
    fn begin_mask(&mut self);
    fn mask_content(&mut self, kind: MaskKind);
    fn end_mask(&mut self);
    fn fill(&mut self, path: &Path, paint: &Paint<'_>, rule: FillRule);
    fn stroke(&mut self, path: &Path, paint: &Paint<'_>, style: &StrokeStyle);
    /// Fills a `<rect>` without rounded corners (Chromium draws it with `drawRect`, whose
    /// edges are not snapped like a path's). By default, the rectangle as a path.
    fn fill_rect(&mut self, rect: Rect, paint: &Paint<'_>) {
        self.fill(&rect_path(rect), paint, FillRule::Winding);
    }
    /// Fills a run of `<text>`: `outline` is its glyph outlines; `glyphs` lets a bitmap
    /// canvas draw the platform browser's glyph masks instead (Chromium does not fill outlines).
    /// By default, the outline.
    fn fill_text(&mut self, glyphs: &TextGlyphs, outline: &Path, paint: &Paint<'_>) {
        let _ = glyphs;
        self.fill(outline, paint, FillRule::Winding);
    }
}

/// The shaped glyphs of a `<text>` run ([`SvgCanvas::fill_text`]).
pub struct TextGlyphs {
    #[cfg(feature = "text")]
    pub(crate) backend: std::sync::Arc<dyn bake_text::TextBackend>,
    #[cfg(feature = "text")]
    pub(crate) paragraph: bake_text::Paragraph,
    /// The run's start on its baseline, in the text element's user space.
    pub origin: Point,
}

#[cfg(feature = "text")]
impl TextGlyphs {
    /// Glyph coverage from the text backend with the run's origin at `origin` (device px) and
    /// `scale` device px per user unit ([`bake_text::TextBackend::glyph_mask`]).
    pub fn masks(&self, origin: Point, scale: f64, color: SvgRgba) -> Option<Vec<bake_text::GlyphMask>> {
        self.backend.glyph_mask(&self.paragraph, (origin.x, origin.y), scale, [color.r, color.g, color.b, color.a])
    }
}

/// A rectangle as a closed path (clockwise from the top left).
pub fn rect_path(r: Rect) -> Path {
    let mut path = Path::default();
    path.move_to(Point::new(r.min_x(), r.min_y()));
    path.line_to(Point::new(r.max_x(), r.min_y()));
    path.line_to(Point::new(r.max_x(), r.max_y()));
    path.line_to(Point::new(r.min_x(), r.max_y()));
    path.close();
    path
}

/// Intrinsic ratio from the viewBox, or from absolute width and height.
pub fn aspect_ratio(svg: &SvgElement) -> Option<f64> {
    aspect_ratio_from_attributes(svg.attribute("viewBox"), svg.exact("width"), svg.exact("height"))
}

/// Intrinsic ratio for layout before constructing the drawable SVG subtree.
pub fn aspect_ratio_from_attributes(view_box: Option<&str>, width: Option<&str>, height: Option<&str>) -> Option<f64> {
    let size = match view_box.and_then(parse_view_box) {
        Some(vb) => vb.standardized_size(),
        None => Size::new(
            absolute_length(width?)?,
            absolute_length(height?)?,
        ),
    };
    size.is_positive().then(|| size.width / size.height)
}

/// Intrinsic size from absolute dimensions, with the viewBox as fallback.
pub fn intrinsic_size(svg: &SvgElement) -> Option<Size> {
    let w = svg.exact("width").and_then(absolute_length);
    let h = svg.exact("height").and_then(absolute_length);
    match (w, h) {
        (Some(w), Some(h)) => Some(Size::new(w, h)),
        (Some(w), None) => Some(Size::new(w, w / aspect_ratio(svg)?)),
        (None, Some(h)) => Some(Size::new(h * aspect_ratio(svg)?, h)),
        (None, None) => view_box(svg).map(Rect::size),
    }
}

/// Root attribute with the box's layout size before pixel snapping, `"<width> <height>"` in
/// CSS px (LayoutUnits; set by bake-document's `snap_specs` on SVG views whose snapped box differs).
pub const LAYOUT_SIZE_ATTRIBUTE: &str = "data-bake-layout-size";

/// Draws an SVG into its laid-out box, using `current_color` for inherited currentColor.
///
/// When the root carries [`LAYOUT_SIZE_ATTRIBUTE`], `size` is the pixel-snapped box and the
/// SVG is laid out as Chromium 159 paints an SVG root: viewBox, preserveAspectRatio and
/// percentages against the unsnapped layout size, drawn unscaled at the snapped origin and
/// clipped to the snapped box. Laid out in the snapped box instead, a `height: auto` chart
/// (308 x 92.390625 → 92) took its meet scale from the height and moved its content 0.65 px
/// right (60 / 255 on every vertical edge); stretched to the snapped box, edges still moved up
/// to 0.4 px (measured against Chromium: unscaled is within 2 / 255).
pub fn draw(
    svg: &SvgElement,
    canvas: &mut (impl SvgCanvas + ?Sized),
    size: Size,
    current_color: SvgRgba,
) {
    if !size.is_positive() {
        return;
    }
    let layout = layout_size(svg).unwrap_or(size);
    let doc = Doc::new(svg, layout);
    canvas.save();
    let mut renderer = Renderer {
        canvas,
        doc: &doc,
        using: HashSet::new(),
    };
    let style = Style::initial(current_color);
    if svg.local_name() == "svg" {
        let clip = Rect::new(0.0, 0.0, size.width, size.height);
        renderer.clipped_viewport(svg, svg, Rect::new(0.0, 0.0, layout.width, layout.height), clip, &style, None);
    } else {
        renderer.render(svg, &style, layout);
    }
    renderer.canvas.restore();
}

/// The root's [`LAYOUT_SIZE_ATTRIBUTE`] (None: absent or not two positive numbers).
fn layout_size(svg: &SvgElement) -> Option<Size> {
    match number_list(svg.attributes.get(LAYOUT_SIZE_ATTRIBUTE)?)?.as_slice() {
        &[w, h] if w > 0.0 && h > 0.0 && w.is_finite() && h.is_finite() => Some(Size::new(w, h)),
        _ => None,
    }
}

fn view_box(el: &SvgElement) -> Option<Rect> {
    parse_view_box(el.attribute("viewBox")?)
}

fn parse_view_box(raw: &str) -> Option<Rect> {
    match number_list(raw)?.as_slice() {
        &[x, y, w, h] => Some(Rect::new(x, y, w, h)),
        _ => None,
    }
}

fn absolute_length(raw: &str) -> Option<f64> {
    let raw = trim_spaces(raw);
    if raw.ends_with('%') {
        None
    } else {
        length(raw, 0.0)
    }
}

fn length(raw: &str, reference: f64) -> Option<f64> {
    length_em(raw, reference, 16.0)
}

fn length_em(raw: &str, reference: f64, em: f64) -> Option<f64> {
    let raw = trim_spaces(raw).to_lowercase();
    let mut s = Scanner::new(&raw);
    let value = s.number()?;
    Some(match trim_spaces(&raw[s.index..]) {
        "" | "px" => value,
        "%" => value / 100.0 * reference,
        "pt" => value * 4.0 / 3.0,
        "pc" => value * 16.0,
        "em" => value * em,
        "rem" => value * 16.0,
        "in" => value * 96.0,
        "cm" => value * 96.0 / 2.54,
        "mm" => value * 96.0 / 25.4,
        "q" => value * 96.0 / 101.6,
        "ex" => value * em / 2.0,
        _ => return None,
    })
}

/// A number or a percentage as a fraction (objectBoundingBox units).
fn fraction(raw: &str) -> Option<f64> {
    let raw = trim_spaces(raw);
    match raw.strip_suffix('%') {
        Some(p) => Some(double(trim_spaces(p))? / 100.0),
        None => double(raw),
    }
}

/// `fill` / `stroke` as specified: a paint server reference keeps its id and fallback.
#[derive(Clone, Debug, PartialEq)]
enum PaintSpec {
    Plain(SvgPaint),
    Server(String, Option<SvgPaint>),
}

fn parse_paint_spec(raw: &str) -> Option<PaintSpec> {
    let value = trim_spaces_and_newlines(raw);
    if value.len() >= 4 && value[..4].eq_ignore_ascii_case("url(") {
        let close = value.find(')')?;
        let inner = trim_spaces(&value[4..close]).trim_matches(['"', '\'']);
        let id = inner.strip_prefix('#')?.to_owned();
        let rest = trim_spaces_and_newlines(&value[close + 1..]);
        let fallback = if rest.is_empty() { None } else { Some(parse_paint(rest)?) };
        return Some(PaintSpec::Server(id, fallback));
    }
    parse_paint(value).map(PaintSpec::Plain)
}

/// `url(#id)` of `clip-path` / `mask`; `none` is None.
fn url_reference(raw: &str) -> Option<String> {
    let value = trim_spaces_and_newlines(raw);
    if value.len() >= 4 && value[..4].eq_ignore_ascii_case("url(") {
        let close = value.find(')')?;
        let inner = trim_spaces(&value[4..close]).trim_matches(['"', '\'']);
        return inner.strip_prefix('#').map(str::to_owned);
    }
    None
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Anchor {
    Start,
    Middle,
    End,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Baseline {
    Alphabetic,
    Middle,
    Central,
    Hanging,
    TextTop,
    TextBottom,
    Mathematical,
}

#[derive(Clone)]
pub(crate) struct Style {
    // Inherited.
    fill: PaintSpec,
    stroke: PaintSpec,
    color: SvgRgba,
    fill_opacity: f64,
    stroke_opacity: f64,
    fill_rule: FillRule,
    clip_rule: FillRule,
    stroke_style: StrokeStyle,
    visible: bool,
    font_family: Rc<Vec<String>>,
    pub(crate) font_size: f64,
    font_weight: i64,
    italic: bool,
    text_anchor: Anchor,
    dominant_baseline: Baseline,
    vars: Rc<HashMap<String, String>>,
    // Not inherited.
    opacity: f64,
    pub(crate) display: bool,
    clip_path: Option<String>,
    mask: Option<String>,
    mask_type: MaskKind,
    stop_color: SvgRgba,
    stop_opacity: f64,
    overflow_visible: bool,
}

impl Style {
    fn initial(color: SvgRgba) -> Self {
        Self {
            fill: PaintSpec::Plain(SvgPaint::Color(SvgRgba::BLACK)),
            stroke: PaintSpec::Plain(SvgPaint::None),
            color,
            fill_opacity: 1.0,
            stroke_opacity: 1.0,
            fill_rule: FillRule::Winding,
            clip_rule: FillRule::Winding,
            stroke_style: StrokeStyle {
                width: 1.0,
                line_cap: LineCap::Butt,
                line_join: LineJoin::Miter,
                miter_limit: 4.0,
                dash_array: Vec::new(),
                dash_phase: 0.0,
            },
            visible: true,
            font_family: Rc::new(vec!["serif".to_owned()]),
            font_size: 16.0,
            font_weight: 400,
            italic: false,
            text_anchor: Anchor::Start,
            dominant_baseline: Baseline::Alphabetic,
            vars: Rc::new(HashMap::new()),
            opacity: 1.0,
            display: true,
            clip_path: None,
            mask: None,
            mask_type: MaskKind::Luminance,
            stop_color: SvgRgba::BLACK,
            stop_opacity: 1.0,
            overflow_visible: false,
        }
    }

    fn resolved(&self, decls: &Decls, viewport: Size) -> Self {
        let mut s = self.clone();
        // Not inherited: back to initial values.
        s.opacity = 1.0;
        s.display = true;
        s.clip_path = None;
        s.mask = None;
        s.mask_type = MaskKind::Luminance;
        s.stop_color = SvgRgba::BLACK;
        s.stop_opacity = 1.0;
        s.overflow_visible = false;
        let custom: Vec<_> = decls.map.iter().filter(|(k, _)| k.starts_with("--")).collect();
        if !custom.is_empty() {
            let mut vars = (*self.vars).clone();
            for (k, v) in custom {
                vars.insert(k.clone(), v.clone());
            }
            s.vars = Rc::new(vars);
        }
        let vars = s.vars.clone();
        let value = |name: &str| -> Option<String> {
            let raw = decls.map.get(name)?;
            let raw = if raw.contains("var(") { css::substitute(raw, &vars)? } else { raw.clone() };
            let raw = trim_spaces_and_newlines(&raw).to_owned();
            (!raw.is_empty() && !raw.eq_ignore_ascii_case("inherit")).then_some(raw)
        };
        let diag = viewport.diagonal();
        s.opacity = value("opacity").as_deref().and_then(opacity).unwrap_or(1.0);
        s.display = !value("display").is_some_and(|v| v.eq_ignore_ascii_case("none"));
        if let Some(v) = value("color") {
            match parse_paint(&v) {
                Some(SvgPaint::Color(color)) => s.color = color,
                Some(SvgPaint::CurrentColor) => {}
                _ => {}
            }
        }
        if let Some(fill) = value("fill").as_deref().and_then(parse_paint_spec) {
            s.fill = fill;
        }
        if let Some(stroke) = value("stroke").as_deref().and_then(parse_paint_spec) {
            s.stroke = stroke;
        }
        if let Some(o) = value("fill-opacity").as_deref().and_then(opacity) {
            s.fill_opacity = o;
        }
        if let Some(o) = value("stroke-opacity").as_deref().and_then(opacity) {
            s.stroke_opacity = o;
        }
        // Font size first: em lengths below depend on it.
        if let Some(v) = value("font-size") {
            let parent = self.font_size;
            let size = match v.to_ascii_lowercase().as_str() {
                "xx-small" => Some(9.0),
                "x-small" => Some(10.0),
                "small" => Some(13.0),
                "medium" => Some(16.0),
                "large" => Some(18.0),
                "x-large" => Some(24.0),
                "xx-large" => Some(32.0),
                "smaller" => Some(parent / 1.2),
                "larger" => Some(parent * 1.2),
                _ => length_em(&v, parent, parent),
            };
            if let Some(size) = size.filter(|&f| f >= 0.0) {
                s.font_size = size;
            }
        }
        let em = s.font_size;
        if let Some(w) = value("stroke-width")
            .and_then(|v| length_em(&v, diag, em))
            .filter(|&w| w >= 0.0)
        {
            s.stroke_style.width = w;
        }
        let rule = |v: Option<String>, current: FillRule| match v.map(|v| v.to_ascii_lowercase()).as_deref() {
            Some("evenodd") => FillRule::EvenOdd,
            Some("nonzero") => FillRule::Winding,
            _ => current,
        };
        s.fill_rule = rule(value("fill-rule"), s.fill_rule);
        s.clip_rule = rule(value("clip-rule"), s.clip_rule);
        if let Some(v) = value("stroke-linecap") {
            match v.to_ascii_lowercase().as_str() {
                "butt" => s.stroke_style.line_cap = LineCap::Butt,
                "round" => s.stroke_style.line_cap = LineCap::Round,
                "square" => s.stroke_style.line_cap = LineCap::Square,
                _ => {}
            }
        }
        if let Some(v) = value("stroke-linejoin") {
            match v.to_ascii_lowercase().as_str() {
                "miter" | "miter-clip" => s.stroke_style.line_join = LineJoin::Miter,
                "round" => s.stroke_style.line_join = LineJoin::Round,
                "bevel" => s.stroke_style.line_join = LineJoin::Bevel,
                _ => {}
            }
        }
        if let Some(m) = value("stroke-miterlimit")
            .as_deref()
            .and_then(double)
            .filter(|&m| m >= 1.0)
        {
            s.stroke_style.miter_limit = m;
        }
        if let Some(v) = value("stroke-dasharray") {
            if v.eq_ignore_ascii_case("none") {
                s.stroke_style.dash_array.clear();
            } else if let Some(mut parts) = length_list(&v, diag) {
                if parts.iter().any(|&p| p < 0.0) || parts.iter().all(|&p| p == 0.0) {
                    parts.clear();
                } else if parts.len() % 2 == 1 {
                    parts.extend_from_within(..);
                }
                s.stroke_style.dash_array = parts;
            }
        }
        if let Some(o) = value("stroke-dashoffset").and_then(|v| length_em(&v, diag, em)) {
            s.stroke_style.dash_phase = o;
        }
        if let Some(v) = value("visibility") {
            match v.to_ascii_lowercase().as_str() {
                "visible" => s.visible = true,
                "hidden" | "collapse" => s.visible = false,
                _ => {}
            }
        }
        if let Some(v) = value("font-family") {
            let families: Vec<String> = v
                .split(',')
                .map(|f| f.trim().trim_matches(['"', '\'']).to_owned())
                .filter(|f| !f.is_empty())
                .collect();
            if !families.is_empty() {
                s.font_family = Rc::new(families);
            }
        }
        if let Some(v) = value("font-weight") {
            match v.to_ascii_lowercase().as_str() {
                "normal" => s.font_weight = 400,
                "bold" => s.font_weight = 700,
                "bolder" => {
                    s.font_weight = match self.font_weight {
                        ..350 => 400,
                        350..550 => 700,
                        _ => 900,
                    }
                }
                "lighter" => {
                    s.font_weight = match self.font_weight {
                        ..550 => 100,
                        550..750 => 400,
                        _ => 700,
                    }
                }
                n => {
                    if let Some(w) = double(n).filter(|w| (1.0..=1000.0).contains(w)) {
                        s.font_weight = w as i64;
                    }
                }
            }
        }
        if let Some(v) = value("font-style") {
            s.italic = matches!(v.to_ascii_lowercase().as_str(), "italic" | "oblique")
                || v.to_ascii_lowercase().starts_with("oblique");
        }
        if let Some(v) = value("text-anchor") {
            match v.to_ascii_lowercase().as_str() {
                "start" => s.text_anchor = Anchor::Start,
                "middle" => s.text_anchor = Anchor::Middle,
                "end" => s.text_anchor = Anchor::End,
                _ => {}
            }
        }
        if let Some(v) = value("dominant-baseline") {
            s.dominant_baseline = match v.to_ascii_lowercase().as_str() {
                "middle" => Baseline::Middle,
                "central" => Baseline::Central,
                "hanging" => Baseline::Hanging,
                "text-before-edge" | "text-top" => Baseline::TextTop,
                "text-after-edge" | "text-bottom" | "ideographic" => Baseline::TextBottom,
                "mathematical" => Baseline::Mathematical,
                _ => Baseline::Alphabetic,
            };
        }
        s.clip_path = value("clip-path").and_then(|v| url_reference(&v));
        s.mask = value("mask").and_then(|v| url_reference(&v));
        if let Some(v) = value("mask-type") {
            s.mask_type = if v.eq_ignore_ascii_case("alpha") { MaskKind::Alpha } else { MaskKind::Luminance };
        }
        if let Some(v) = value("stop-color") {
            match parse_paint(&v) {
                Some(SvgPaint::Color(c)) => s.stop_color = c,
                Some(SvgPaint::CurrentColor) => s.stop_color = s.color,
                _ => {}
            }
        }
        if let Some(o) = value("stop-opacity").as_deref().and_then(opacity) {
            s.stop_opacity = o;
        }
        if let Some(v) = value("overflow") {
            s.overflow_visible = v.eq_ignore_ascii_case("visible") || v.eq_ignore_ascii_case("auto");
        }
        s
    }
}

fn opacity(raw: &str) -> Option<f64> {
    let raw = trim_spaces(raw);
    let value = if let Some(p) = raw.strip_suffix('%') {
        double(p)? / 100.0
    } else {
        double(raw)?
    };
    Some(clamp(value))
}

fn length_list(raw: &str, reference: f64) -> Option<Vec<f64>> {
    let parts: Vec<_> = raw
        .split([',', ' ', '\t', '\n'])
        .filter(|t| !t.is_empty())
        .map(|t| length(t, reference))
        .collect::<Option<_>>()?;
    (!parts.is_empty()).then_some(parts)
}

/// The cascaded declarations of one element: presentation attributes, then the `<style>`
/// sheet's rules, the `style` attribute, and the `!important` ones (later wins).
#[derive(Default)]
struct Decls {
    map: HashMap<String, String>,
}

/// `strokeWidth` -> `stroke-width`.
fn kebab(name: &str) -> String {
    let mut out = String::with_capacity(name.len() + 2);
    for c in name.chars() {
        if c.is_ascii_uppercase() {
            out.push('-');
            out.push(c.to_ascii_lowercase());
        } else {
            out.push(c);
        }
    }
    out
}

/// The whole document: elements by id, the style sheet, cascaded declarations, parents.
pub(crate) struct Doc<'a> {
    root: &'a SvgElement,
    root_size: Size,
    ids: HashMap<&'a str, &'a SvgElement>,
    decls: HashMap<*const SvgElement, Decls>,
    parents: HashMap<*const SvgElement, &'a SvgElement>,
}

impl<'a> Doc<'a> {
    fn new(root: &'a SvgElement, root_size: Size) -> Self {
        let sheet = Sheet::collect(root);
        let mut doc = Self {
            root,
            root_size,
            ids: HashMap::new(),
            decls: HashMap::new(),
            parents: HashMap::new(),
        };
        let mut ancestors: Vec<&'a SvgElement> = Vec::new();
        doc.index(root, &sheet, &mut ancestors);
        doc
    }

    fn index(&mut self, el: &'a SvgElement, sheet: &Sheet, ancestors: &mut Vec<&'a SvgElement>) {
        if el.is_text() {
            return;
        }
        if let Some(id) = el.exact("id") {
            self.ids.entry(id).or_insert(el);
        }
        let mut map = HashMap::new();
        for (k, v) in &el.attributes {
            let name = if k.starts_with("--") { k.clone() } else { kebab(k) };
            if name.starts_with("--") || css::PROPERTIES.contains(&name.as_str()) {
                map.insert(name, v.clone());
            }
        }
        let inline = el.exact("style").map(css::declarations).unwrap_or_default();
        let apply = |map: &mut HashMap<String, String>, ds: &[Declaration], important: bool| {
            for d in ds.iter().filter(|d| d.important == important) {
                map.insert(d.name.clone(), d.value.clone());
            }
        };
        if sheet.is_empty() {
            apply(&mut map, &inline, false);
            apply(&mut map, &inline, true);
        } else {
            let nearest_first: Vec<&SvgElement> = ancestors.iter().rev().copied().collect();
            let (normal, important) = sheet.matched(el, &nearest_first);
            apply(&mut map, &normal, false);
            apply(&mut map, &inline, false);
            apply(&mut map, &important, true);
            apply(&mut map, &inline, true);
        }
        self.decls.insert(el as *const _, Decls { map });
        ancestors.push(el);
        for c in &el.children {
            if !c.is_text() {
                self.parents.insert(c as *const _, el);
            }
            self.index(c, sheet, ancestors);
        }
        ancestors.pop();
    }

    fn decls(&self, el: &SvgElement) -> &Decls {
        static EMPTY: std::sync::OnceLock<Decls> = std::sync::OnceLock::new();
        self.decls
            .get(&(el as *const _))
            .unwrap_or_else(|| EMPTY.get_or_init(Decls::default))
    }

    pub(crate) fn style(&self, el: &SvgElement, parent: &Style, viewport: Size) -> Style {
        parent.resolved(self.decls(el), viewport)
    }

    /// The style `el` has where it is in the document (paint servers, clip paths and masks
    /// inherit from their own ancestors, not from the element that references them).
    fn context_style(&self, el: &SvgElement, base: &Style) -> Style {
        let mut chain = vec![el];
        let mut at = el;
        while let Some(&p) = self.parents.get(&(at as *const _)) {
            chain.push(p);
            at = p;
        }
        let mut style = Style::initial(base.color);
        style.vars = base.vars.clone();
        for e in chain.into_iter().rev() {
            style = self.style(e, &style, self.root_size);
        }
        // The outermost <svg> inherits its color from the host element.
        let _ = self.root;
        style
    }

    fn get(&self, id: &str) -> Option<&'a SvgElement> {
        self.ids.get(id).copied()
    }
}

/// The `href` (or `xlink:href`) target id.
fn href(el: &SvgElement) -> Option<&str> {
    el.exact("href")
        .or_else(|| el.exact("xlink:href"))
        .or_else(|| el.exact("xlinkHref"))
        .and_then(|h| trim_spaces(h).strip_prefix('#'))
}

const MAX_USE_DEPTH: usize = 32;

struct Renderer<'a, 'd, Canvas: ?Sized> {
    canvas: &'a mut Canvas,
    doc: &'d Doc<'d>,
    /// `<use>` targets being drawn (cycles draw nothing).
    using: HashSet<*const SvgElement>,
}

impl<'d, Canvas: SvgCanvas + ?Sized> Renderer<'_, 'd, Canvas> {
    /// A new viewport: the outermost `<svg>`, a nested `<svg>`, or a `<symbol>` instance.
    /// `el` holds the viewBox / preserveAspectRatio, `styled` the style (the `<use>` for a
    /// symbol).
    fn viewport(&mut self, el: &SvgElement, styled: &SvgElement, viewport: Rect, parent: &Style, pre: Option<Style>) {
        self.clipped_viewport(el, styled, viewport, viewport, parent, pre);
    }

    /// [`Self::viewport`] whose overflow clip is `clip` (the outermost SVG: its pixel-snapped box).
    fn clipped_viewport(&mut self, el: &SvgElement, styled: &SvgElement, viewport: Rect, clip: Rect, parent: &Style, pre: Option<Style>) {
        let size = viewport.size();
        let style = pre.unwrap_or_else(|| self.doc.style(styled, parent, size));
        if !style.display || !viewport.standardized_size().is_positive() {
            return;
        }
        self.canvas.save();
        if !style.overflow_visible {
            self.canvas.clip(clip);
        }
        let content_size = if let Some(vb) = view_box(el) {
            if !vb.standardized_size().is_positive() {
                self.canvas.restore();
                return;
            }
            self.canvas.concatenate(view_box_transform(
                vb,
                viewport,
                el.attribute("preserveAspectRatio"),
            ));
            vb.size()
        } else {
            self.canvas
                .concatenate(Transform::translation(viewport.min_x(), viewport.min_y()));
            size
        };
        self.effects(el, &style, content_size, |r| r.children(el, &style, content_size));
        self.canvas.restore();
    }

    fn render(&mut self, el: &SvgElement, parent: &Style, vp: Size) {
        if el.is_text() {
            return;
        }
        let tag = el.local_name();
        match tag.as_str() {
            "svg" => {
                let style = self.doc.style(el, parent, vp);
                let rect = self.nested_rect(el, vp, None);
                self.with_transform(el, |r| r.viewport(el, el, rect, parent, Some(style)));
            }
            "g" | "a" | "switch" => {
                let style = self.doc.style(el, parent, vp);
                if !style.display {
                    return;
                }
                self.with_transform(el, |r| {
                    r.effects(el, &style, vp, |r| r.children(el, &style, vp));
                });
            }
            "use" => self.use_element(el, parent, vp),
            "text" => {
                let style = self.doc.style(el, parent, vp);
                if !style.display {
                    return;
                }
                self.with_transform(el, |r| {
                    r.effects(el, &style, vp, |r| r.text(el, &style, vp));
                });
            }
            _ => {
                let Some(path) = shape_path(el, &tag, vp) else {
                    return;
                };
                let style = self.doc.style(el, parent, vp);
                if !style.display || !style.visible {
                    return;
                }
                let plain_rect = (tag == "rect").then(|| plain_rect(el, vp)).flatten();
                self.with_transform(el, |r| {
                    r.effects(el, &style, vp, |r| r.paint(&path, plain_rect, &style, vp));
                });
            }
        }
    }

    fn nested_rect(&self, el: &SvgElement, vp: Size, sized_by: Option<&SvgElement>) -> Rect {
        let len = |e: &SvgElement, name, reference| e.exact(name).and_then(|v| length(v, reference));
        let dim = |name, reference| {
            sized_by
                .and_then(|u| len(u, name, reference))
                .or_else(|| len(el, name, reference))
                .unwrap_or(reference)
        };
        Rect::new(
            len(el, "x", vp.width).unwrap_or(0.0),
            len(el, "y", vp.height).unwrap_or(0.0),
            dim("width", vp.width),
            dim("height", vp.height),
        )
    }

    fn with_transform(&mut self, el: &SvgElement, body: impl FnOnce(&mut Self)) {
        self.canvas.save();
        if let Some(transform) = el.exact("transform").and_then(Transform::parse) {
            self.canvas.concatenate(transform);
        }
        body(self);
        self.canvas.restore();
    }

    fn use_element(&mut self, el: &SvgElement, parent: &Style, vp: Size) {
        let Some(target) = href(el).and_then(|id| self.doc.get(id)) else {
            return;
        };
        let key = target as *const SvgElement;
        if self.using.contains(&key) || self.using.len() >= MAX_USE_DEPTH {
            return;
        }
        let style = self.doc.style(el, parent, vp);
        if !style.display {
            return;
        }
        let x = el.exact("x").and_then(|v| length(v, vp.width)).unwrap_or(0.0);
        let y = el.exact("y").and_then(|v| length(v, vp.height)).unwrap_or(0.0);
        self.using.insert(key);
        self.with_transform(el, |r| {
            r.canvas.concatenate(Transform::translation(x, y));
            r.effects(el, &style, vp, |r| match target.local_name().as_str() {
                "symbol" => {
                    let rect = r.nested_rect(target, vp, Some(el));
                    let rect = Rect::new(0.0, 0.0, rect.width, rect.height);
                    let symbol_style = r.doc.style(target, &style, vp);
                    r.with_transform(target, |r| r.viewport(target, target, rect, &style, Some(symbol_style)));
                }
                "svg" => {
                    let rect = r.nested_rect(target, vp, Some(el));
                    let rect = Rect::new(rect.x, rect.y, rect.width, rect.height);
                    let svg_style = r.doc.style(target, &style, vp);
                    r.with_transform(target, |r| r.viewport(target, target, rect, &style, Some(svg_style)));
                }
                _ => r.render(target, &style, vp),
            });
        });
        self.using.remove(&key);
    }

    fn children(&mut self, el: &SvgElement, style: &Style, size: Size) {
        for child in &el.children {
            self.render(child, style, size);
        }
    }

    /// Clip path, mask and group opacity around `body`.
    fn effects(&mut self, el: &SvgElement, style: &Style, vp: Size, body: impl FnOnce(&mut Self)) {
        let clip = style.clip_path.as_deref().map(|id| self.doc.get(id).filter(|c| c.local_name() == "clippath"));
        let mask = style.mask.as_deref().map(|id| self.doc.get(id).filter(|m| m.local_name() == "mask"));
        // A reference to nothing (or to the wrong element) draws nothing, as in Chrome.
        if matches!(clip, Some(None)) || matches!(mask, Some(None)) {
            return;
        }
        let clip = clip.flatten();
        let mask = mask.flatten();
        if clip.is_none() && mask.is_none() {
            self.with_opacity(style.opacity, body);
            return;
        }
        let bbox = if clip.is_some_and(|c| units(c, "clipPathUnits", true))
            || mask.is_some_and(|m| units(m, "maskUnits", false) || units(m, "maskContentUnits", true))
        {
            self.bbox(el, style, vp)
        } else {
            None
        };
        self.canvas.save();
        let clip_layer = match clip {
            Some(c) => match self.clip_paths(c, el, style, vp, bbox) {
                Some(layer) => layer,
                None => {
                    self.canvas.restore();
                    return;
                }
            },
            None => None,
        };
        if clip_layer.is_some() {
            self.canvas.begin_mask();
        }
        if let Some(m) = mask {
            self.canvas.begin_mask();
            self.with_opacity(style.opacity, body);
            self.mask_content(m, style, vp, bbox);
            self.canvas.end_mask();
        } else {
            self.with_opacity(style.opacity, body);
        }
        if let Some(shapes) = clip_layer {
            self.canvas.mask_content(MaskKind::Alpha);
            for (path, rule) in shapes {
                self.canvas.fill(&path, &Paint::Color(SvgRgba::BLACK), rule);
            }
            self.canvas.end_mask();
        }
        self.canvas.restore();
    }

    /// Applies a `<clipPath>`: one shape becomes a path clip (Some(None)); several come back as
    /// shapes to draw as an alpha mask. None: the clip region is empty.
    #[allow(clippy::type_complexity)]
    fn clip_paths(
        &mut self,
        clip: &SvgElement,
        target: &SvgElement,
        target_style: &Style,
        vp: Size,
        bbox: Option<Rect>,
    ) -> Option<Option<Vec<(Path, FillRule)>>> {
        let _ = target;
        let mut base = self.doc.context_style(clip, target_style);
        base.opacity = 1.0;
        let mut t = clip.exact("transform").and_then(Transform::parse).unwrap_or(Transform::IDENTITY);
        if units(clip, "clipPathUnits", true) {
            let b = bbox.filter(|b| b.width > 0.0 && b.height > 0.0)?;
            t = t.then(Transform::new(b.width, 0.0, 0.0, b.height, b.x, b.y));
        }
        let mut shapes = Vec::new();
        for child in &clip.children {
            self.clip_shapes(child, &base, vp, t, &mut shapes, 0);
        }
        match shapes.len() {
            0 => None,
            1 => {
                let (path, rule) = shapes.pop().unwrap();
                self.canvas.clip_path(&path, rule);
                Some(None)
            }
            _ => Some(Some(shapes)),
        }
    }

    fn clip_shapes(&mut self, el: &SvgElement, parent: &Style, vp: Size, t: Transform, out: &mut Vec<(Path, FillRule)>, depth: usize) {
        if el.is_text() || depth > MAX_USE_DEPTH {
            return;
        }
        let tag = el.local_name();
        let style = self.doc.style(el, parent, vp);
        if !style.display {
            return;
        }
        let t = el.exact("transform").and_then(Transform::parse).unwrap_or(Transform::IDENTITY).then(t);
        match tag.as_str() {
            "use" => {
                let Some(target) = href(el).and_then(|id| self.doc.get(id)) else { return };
                let x = el.exact("x").and_then(|v| length(v, vp.width)).unwrap_or(0.0);
                let y = el.exact("y").and_then(|v| length(v, vp.height)).unwrap_or(0.0);
                if matches!(target.local_name().as_str(), "use" | "text") || shape_path(target, &target.local_name(), vp).is_some() {
                    self.clip_shapes(target, &style, vp, Transform::translation(x, y).then(t), out, depth + 1);
                }
            }
            "text" => {
                if style.visible {
                    for run in self.text_runs(el, &style, vp) {
                        out.push((run.path.transformed(t), style.clip_rule));
                    }
                }
            }
            _ => {
                if style.visible
                    && let Some(path) = shape_path(el, &tag, vp)
                {
                    out.push((path.transformed(t), style.clip_rule));
                }
            }
        }
    }

    fn mask_content(&mut self, mask: &SvgElement, target_style: &Style, vp: Size, bbox: Option<Rect>) {
        let style = self.doc.context_style(mask, target_style);
        self.canvas.mask_content(style.mask_type);
        // The mask region.
        let user = !units(mask, "maskUnits", false);
        let get = |name: &str, default: &str| mask.exact(name).unwrap_or(default).to_owned();
        let (x, y, w, h) = (get("x", "-10%"), get("y", "-10%"), get("width", "120%"), get("height", "120%"));
        let region = if user {
            (|| {
                Some(Rect::new(
                    length(&x, vp.width)?,
                    length(&y, vp.height)?,
                    length(&w, vp.width)?,
                    length(&h, vp.height)?,
                ))
            })()
        } else {
            bbox.filter(|b| b.width > 0.0 && b.height > 0.0).and_then(|b| {
                Some(Rect::new(
                    b.x + fraction(&x)? * b.width,
                    b.y + fraction(&y)? * b.height,
                    fraction(&w)? * b.width,
                    fraction(&h)? * b.height,
                ))
            })
        };
        let Some(region) = region.filter(|r| r.width > 0.0 && r.height > 0.0) else {
            return;
        };
        self.canvas.save();
        self.canvas.clip(region);
        let mut content_vp = vp;
        if units(mask, "maskContentUnits", true) {
            let Some(b) = bbox.filter(|b| b.width > 0.0 && b.height > 0.0) else {
                self.canvas.restore();
                return;
            };
            self.canvas.concatenate(Transform::new(b.width, 0.0, 0.0, b.height, b.x, b.y));
            content_vp = Size::new(1.0, 1.0);
        }
        self.children(mask, &style, content_vp);
        self.canvas.restore();
    }

    fn with_opacity(&mut self, opacity: f64, body: impl FnOnce(&mut Self)) {
        if opacity >= 1.0 {
            body(self);
        } else if opacity > 0.0 {
            self.canvas.begin_layer(opacity);
            body(self);
            self.canvas.end_layer();
        }
    }

    /// The paint of `fill` or `stroke` (None: nothing to draw).
    fn resolve_paint(&self, spec: &PaintSpec, opacity: f64, style: &Style, bbox: &dyn Fn() -> Option<Rect>, vp: Size) -> Option<Resolved> {
        let plain = |p: SvgPaint| -> Option<Resolved> {
            let mut color = match p {
                SvgPaint::None => return None,
                SvgPaint::CurrentColor => style.color,
                SvgPaint::Color(c) => c,
            };
            color.a *= opacity;
            (color.a > 0.0).then_some(Resolved::Color(color))
        };
        match spec {
            PaintSpec::Plain(p) => plain(*p),
            PaintSpec::Server(id, fallback) => {
                let Some(server) = self.doc.get(id) else {
                    return fallback.and_then(plain);
                };
                match server.local_name().as_str() {
                    "lineargradient" | "radialgradient" => self.gradient(server, opacity, style, bbox, vp),
                    _ => fallback.and_then(plain),
                }
            }
        }
    }

    fn gradient(&self, el: &SvgElement, opacity: f64, style: &Style, bbox: &dyn Fn() -> Option<Rect>, vp: Size) -> Option<Resolved> {
        // The href chain: attributes and stops come from the first gradient that has them.
        let mut chain = vec![el];
        while let Some(next) = href(chain.last().unwrap()).and_then(|id| self.doc.get(id)) {
            if chain.iter().any(|&c| std::ptr::eq(c, next))
                || !matches!(next.local_name().as_str(), "lineargradient" | "radialgradient")
                || chain.len() > 16
            {
                break;
            }
            chain.push(next);
        }
        let attr = |name: &str| chain.iter().find_map(|c| c.exact(name));
        let stop_parent = chain.iter().find(|c| c.children.iter().any(|s| s.local_name() == "stop"))?;
        let mut stops: Vec<GradientStop> = Vec::new();
        let base = self.doc.context_style(stop_parent, style);
        for s in stop_parent.children.iter().filter(|s| s.local_name() == "stop") {
            let st = self.doc.style(s, &base, vp);
            let offset = s
                .exact("offset")
                .and_then(fraction)
                .map(clamp)
                .unwrap_or(0.0)
                .max(stops.last().map_or(0.0, |l| l.offset));
            let mut color = st.stop_color;
            color.a *= st.stop_opacity * opacity;
            stops.push(GradientStop { offset, color });
        }
        if stops.is_empty() {
            return None;
        }
        if stops.len() == 1 || stops.iter().all(|s| s.offset == stops[0].offset) {
            let c = stops.last().unwrap().color;
            return (c.a > 0.0).then_some(Resolved::Color(c));
        }
        let object = attr("gradientUnits").is_none_or(|u| trim_spaces(u) != "userSpaceOnUse");
        let gradient_transform = attr("gradientTransform").and_then(Transform::parse).unwrap_or(Transform::IDENTITY);
        let (to_user, w, h) = if object {
            let b = bbox().filter(|b| b.width > 0.0 && b.height > 0.0)?;
            (gradient_transform.then(Transform::new(b.width, 0.0, 0.0, b.height, b.x, b.y)), 1.0, 1.0)
        } else {
            (gradient_transform, vp.width, vp.height)
        };
        let d = Size::new(w, h).diagonal();
        let coord = |name: &str, reference: f64, default: f64| -> f64 {
            attr(name)
                .and_then(|v| if object { fraction(v) } else { length(v, reference) })
                .unwrap_or(default)
        };
        let spread = match attr("spreadMethod").map(trim_spaces) {
            Some("reflect") => SpreadMethod::Reflect,
            Some("repeat") => SpreadMethod::Repeat,
            _ => SpreadMethod::Pad,
        };
        let kind = if el.local_name() == "lineargradient" {
            let x1 = coord("x1", w, 0.0);
            let y1 = coord("y1", h, 0.0);
            let x2 = coord("x2", w, w);
            let y2 = coord("y2", h, 0.0);
            if x1 == x2 && y1 == y2 {
                let c = stops.last().unwrap().color;
                return (c.a > 0.0).then_some(Resolved::Color(c));
            }
            GradientKind::Linear { x1, y1, x2, y2 }
        } else {
            let cx = coord("cx", w, 0.5 * w);
            let cy = coord("cy", h, 0.5 * h);
            let r = coord("r", d, 0.5 * d);
            let fx = coord("fx", w, cx);
            let fy = coord("fy", h, cy);
            if r <= 0.0 {
                let c = stops.last().unwrap().color;
                return (c.a > 0.0).then_some(Resolved::Color(c));
            }
            GradientKind::Radial { cx, cy, r, fx, fy }
        };
        Some(Resolved::Gradient(Gradient { kind, stops, spread, transform: to_user }))
    }

    fn paint(&mut self, path: &Path, rect: Option<Rect>, style: &Style, vp: Size) {
        let bbox = || path.bounding_box_of_path();
        if let Some(paint) = self.resolve_paint(&style.fill, style.fill_opacity, style, &bbox, vp) {
            match rect {
                Some(r) => self.canvas.fill_rect(r, &paint.as_paint()),
                None => self.canvas.fill(path, &paint.as_paint(), style.fill_rule),
            }
        }
        if style.stroke_style.width > 0.0
            && let Some(paint) = self.resolve_paint(&style.stroke, style.stroke_opacity, style, &bbox, vp)
        {
            self.canvas.stroke(path, &paint.as_paint(), &style.stroke_style);
        }
    }

    /// The object bounding box of `el` in its user space (fill geometry, no stroke).
    fn bbox(&self, el: &SvgElement, style: &Style, vp: Size) -> Option<Rect> {
        self.bbox_depth(el, style, vp, 0)
    }

    fn bbox_depth(&self, el: &SvgElement, style: &Style, vp: Size, depth: usize) -> Option<Rect> {
        if depth > MAX_USE_DEPTH || el.is_text() {
            return None;
        }
        let tag = el.local_name();
        match tag.as_str() {
            "g" | "a" | "switch" | "svg" | "symbol" => {
                let mut out: Option<Rect> = None;
                for c in &el.children {
                    if c.is_text() {
                        continue;
                    }
                    let cs = self.doc.style(c, style, vp);
                    if !cs.display {
                        continue;
                    }
                    if let Some(b) = self.bbox_depth(c, &cs, vp, depth + 1) {
                        let b = match c.exact("transform").and_then(Transform::parse) {
                            Some(t) => transform_rect(b, t),
                            None => b,
                        };
                        out = Some(out.map_or(b, |o| o.union(b)));
                    }
                }
                out
            }
            "use" => {
                let target = href(el).and_then(|id| self.doc.get(id))?;
                let x = el.exact("x").and_then(|v| length(v, vp.width)).unwrap_or(0.0);
                let y = el.exact("y").and_then(|v| length(v, vp.height)).unwrap_or(0.0);
                let ts = self.doc.style(target, style, vp);
                let b = self.bbox_depth(target, &ts, vp, depth + 1)?;
                let b = match target.exact("transform").and_then(Transform::parse) {
                    Some(t) if target.local_name() != "symbol" => transform_rect(b, t),
                    _ => b,
                };
                Some(Rect::new(b.x + x, b.y + y, b.width, b.height))
            }
            "text" => {
                let runs = self.text_runs(el, style, vp);
                runs.iter().map(|r| r.cell).reduce(Rect::union)
            }
            _ => shape_path(el, &tag, vp)?.bounding_box_of_path(),
        }
    }

    fn text(&mut self, el: &SvgElement, style: &Style, vp: Size) {
        for run in self.text_runs(el, style, vp) {
            if !run.style.visible {
                continue;
            }
            let cell = run.cell;
            let bbox = || Some(cell);
            if let Some(paint) = self.resolve_paint(&run.style.fill, run.style.fill_opacity, &run.style, &bbox, vp) {
                match &run.glyphs {
                    Some(g) => self.canvas.fill_text(g, &run.path, &paint.as_paint()),
                    None => self.canvas.fill(&run.path, &paint.as_paint(), FillRule::Winding),
                }
            }
            if run.style.stroke_style.width > 0.0
                && let Some(paint) = self.resolve_paint(&run.style.stroke, run.style.stroke_opacity, &run.style, &bbox, vp)
            {
                self.canvas.stroke(&run.path, &paint.as_paint(), &run.style.stroke_style);
            }
        }
    }

    fn text_runs(&self, el: &SvgElement, style: &Style, vp: Size) -> Vec<TextRun> {
        crate::text::layout(self.doc, el, style, vp)
    }
}

enum Resolved {
    Color(SvgRgba),
    Gradient(Gradient),
}

impl Resolved {
    fn as_paint(&self) -> Paint<'_> {
        match self {
            Resolved::Color(c) => Paint::Color(*c),
            Resolved::Gradient(g) => Paint::Gradient(g),
        }
    }
}

/// `objectBoundingBox` (or, with `user_default`, unless set to it) for a units attribute.
fn units(el: &SvgElement, name: &str, user_default: bool) -> bool {
    match el.exact(name).map(trim_spaces) {
        Some("objectBoundingBox") => true,
        Some("userSpaceOnUse") => false,
        _ => !user_default,
    }
}

fn transform_rect(r: Rect, t: Transform) -> Rect {
    let pts = [
        t.apply(Point::new(r.min_x(), r.min_y())),
        t.apply(Point::new(r.max_x(), r.min_y())),
        t.apply(Point::new(r.min_x(), r.max_y())),
        t.apply(Point::new(r.max_x(), r.max_y())),
    ];
    let (mut x0, mut y0, mut x1, mut y1) = (f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY);
    for p in pts {
        x0 = x0.min(p.x);
        y0 = y0.min(p.y);
        x1 = x1.max(p.x);
        y1 = y1.max(p.y);
    }
    Rect::new(x0, y0, x1 - x0, y1 - y0)
}

impl Path {
    /// The path with every point mapped through `t` (exact for lines and Béziers).
    pub fn transformed(&self, t: Transform) -> Path {
        let mut out = Path::default();
        for &c in self.commands() {
            match c {
                PathCommand::MoveTo(p) => out.move_to(t.apply(p)),
                PathCommand::LineTo(p) => out.line_to(t.apply(p)),
                PathCommand::QuadTo { control, end } => out.quad_to(t.apply(control), t.apply(end)),
                PathCommand::CubicTo { control1, control2, end } => {
                    out.cubic_to(t.apply(control1), t.apply(control2), t.apply(end))
                }
                PathCommand::ConicTo { control, end, weight } => out.conic_to(t.apply(control), t.apply(end), weight),
                PathCommand::Close => out.close(),
            }
        }
        out
    }
}

/// A shaped piece of `<text>`: glyph outlines in the text element's user space, its style and
/// its cell (advance by ascent + descent) for bounding boxes.
pub(crate) struct TextRun {
    pub path: Path,
    pub style: Style,
    pub cell: Rect,
    pub glyphs: Option<TextGlyphs>,
}

#[cfg_attr(not(feature = "text"), allow(dead_code))]
impl Style {
    pub(crate) fn font(&self) -> (Rc<Vec<String>>, f64, i64, bool) {
        (self.font_family.clone(), self.font_size, self.font_weight, self.italic)
    }
    pub(crate) fn anchor(&self) -> i8 {
        match self.text_anchor {
            Anchor::Start => 0,
            Anchor::Middle => 1,
            Anchor::End => 2,
        }
    }
    /// Downward shift of the alphabetic baseline for `dominant-baseline`, from font metrics.
    pub(crate) fn baseline_shift(&self, ascent: f64, descent: f64, x_height: f64) -> f64 {
        match self.dominant_baseline {
            Baseline::Alphabetic => 0.0,
            Baseline::Middle => x_height / 2.0,
            Baseline::Central => (ascent - descent) / 2.0,
            Baseline::Hanging => ascent * 0.8,
            Baseline::TextTop => ascent,
            Baseline::TextBottom => -descent,
            Baseline::Mathematical => ascent / 2.0,
        }
    }
}

pub(crate) fn text_length(raw: &str, reference: f64, em: f64) -> Option<f64> {
    length_em(raw, reference, em)
}

fn view_box_transform(vb: Rect, viewport: Rect, preserve_aspect_ratio: Option<&str>) -> Transform {
    let mut tokens = preserve_aspect_ratio
        .unwrap_or("")
        .split([' ', ',', '\t'])
        .filter(|s| !s.is_empty());
    let mut align = tokens.next().unwrap_or("xMidYMid");
    if align == "defer" {
        align = tokens.next().unwrap_or("xMidYMid");
    }
    let slice = tokens.next() == Some("slice");
    let vw = viewport.standardized_size().width;
    let vh = viewport.standardized_size().height;
    let bw = vb.standardized_size().width;
    let bh = vb.standardized_size().height;
    let sx = vw / bw;
    let sy = vh / bh;
    if align == "none" {
        return Transform::new(
            sx,
            0.0,
            0.0,
            sy,
            viewport.min_x() - vb.min_x() * sx,
            viewport.min_y() - vb.min_y() * sy,
        );
    }
    let s = if slice { sx.max(sy) } else { sx.min(sy) };
    let fx = if align.starts_with("xMin") {
        0.0
    } else if align.starts_with("xMax") {
        1.0
    } else {
        0.5
    };
    let fy = if align.ends_with("YMin") {
        0.0
    } else if align.ends_with("YMax") {
        1.0
    } else {
        0.5
    };
    let tx = viewport.min_x() - vb.min_x() * s + (vw - bw * s) * fx;
    let ty = viewport.min_y() - vb.min_y() * s + (vh - bh * s) * fy;
    Transform::new(s, 0.0, 0.0, s, tx, ty)
}

/// A `<rect>` with no rounded corners, as a rectangle.
fn plain_rect(el: &SvgElement, vp: Size) -> Option<Rect> {
    let len = |name, reference| el.exact(name).and_then(|v| length(v, reference));
    let rx = len("rx", vp.width).filter(|&r| r > 0.0);
    let ry = len("ry", vp.height).filter(|&r| r > 0.0);
    if rx.is_some() || ry.is_some() {
        return None;
    }
    let r = Rect::new(
        len("x", vp.width).unwrap_or(0.0),
        len("y", vp.height).unwrap_or(0.0),
        len("width", vp.width)?,
        len("height", vp.height)?,
    );
    r.size().is_positive().then_some(r)
}

fn shape_path(el: &SvgElement, tag: &str, vp: Size) -> Option<Path> {
    let w = vp.width;
    let h = vp.height;
    let len = |name, reference| el.exact(name).and_then(|v| length(v, reference));
    let mut path = Path::default();
    match tag {
        "path" => {
            path = parse_path_chromium(el.exact("d")?);
            if path.is_empty() {
                return None;
            }
        }
        "rect" => {
            let x = len("x", w).unwrap_or(0.0);
            let y = len("y", h).unwrap_or(0.0);
            let size = Size::new(len("width", w)?, len("height", h)?);
            if !size.is_positive() {
                return None;
            }
            let rx = len("rx", w).filter(|&r| r >= 0.0);
            let ry = len("ry", h).filter(|&r| r >= 0.0);
            let (rx, ry) = (rx.or(ry).unwrap_or(0.0), ry.or(rx).unwrap_or(0.0));
            // Blink: float geometry, radii clamped to half the size, `addRRect` (start 0) or
            // `addRect`.
            let f = |v: f64| v as f32;
            path = Path::from_skia(&crate::skia::blink::rect(f(x), f(y), f(size.width), f(size.height), f(rx), f(ry)));
        }
        "circle" | "ellipse" => {
            let cx = len("cx", w).unwrap_or(0.0);
            let cy = len("cy", h).unwrap_or(0.0);
            let (rx, ry) = if tag == "circle" {
                let r = len("r", vp.diagonal())?;
                (r, r)
            } else {
                let rx = len("rx", w);
                let ry = len("ry", h);
                (rx.or(ry)?, ry.or(rx)?)
            };
            if !(rx > 0.0 && ry > 0.0) {
                return None;
            }
            // Blink draws the object bounding box with `drawOval` (`SkPath::Oval`, start 1).
            path = Path::from_skia(&crate::skia::blink::oval(cx as f32, cy as f32, rx as f32, ry as f32));
        }
        "line" => {
            path.move_to(Point::new(
                len("x1", w).unwrap_or(0.0),
                len("y1", h).unwrap_or(0.0),
            ));
            path.line_to(Point::new(
                len("x2", w).unwrap_or(0.0),
                len("y2", h).unwrap_or(0.0),
            ));
        }
        "polygon" | "polyline" => {
            let values = Scanner::new(el.exact("points")?).numbers();
            if values.len() < 4 {
                return None;
            }
            let mut points = values
                .as_chunks::<2>()
                .0
                .iter()
                .map(|&[x, y]| Point::new(x, y));
            path.move_to(points.next()?);
            for point in points {
                path.line_to(point);
            }
            if tag == "polygon" {
                path.close();
            }
        }
        _ => return None,
    }
    Some(path)
}

#[allow(dead_code)]
fn rounded_rect(path: &mut Path, rect: Rect, rx: f64, ry: f64) {
    let (l, t, r, b) = (rect.min_x(), rect.min_y(), rect.max_x(), rect.max_y());
    let dx = rx * 0.552_284_749_8;
    let dy = ry * 0.552_284_749_8;
    let mid_y = t + rect.height / 2.0;
    let p = Point::new;
    path.move_to(p(r, mid_y));
    if mid_y < b - ry {
        path.line_to(p(r, b - ry));
    }
    path.cubic_to(p(r, b - ry + dy), p(r - rx + dx, b), p(r - rx, b));
    if l + rx < r - rx {
        path.line_to(p(l + rx, b));
    }
    path.cubic_to(p(l + rx - dx, b), p(l, b - ry + dy), p(l, b - ry));
    if t + ry < b - ry {
        path.line_to(p(l, t + ry));
    }
    path.cubic_to(p(l, t + ry - dy), p(l + rx - dx, t), p(l + rx, t));
    if l + rx < r - rx {
        path.line_to(p(r - rx, t));
    }
    path.cubic_to(p(r - rx + dx, t), p(r, t + ry - dy), p(r, t + ry));
    path.close();
}
