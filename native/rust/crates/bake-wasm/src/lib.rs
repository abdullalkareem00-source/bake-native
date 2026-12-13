//! WebAssembly bridge for BakeNative Studio (`bake-wasm`).
//!
//! Runs the real `bake-core` document tree, `bake-css` cascade, `Taffy 0.16` layout engine,
//! and binary `.baked` (`BN2B`) fail-closed loader inside the browser via `wasm32-unknown-unknown`.
//!
//! Browser hosts provide proportional text measurement via the imported `env.env_measure_text`
//! function (backed by Canvas 2D `measureText` + line wrapping) so Taffy computes accurate
//! geometry for arbitrary fonts and scripts.

#![allow(unsafe_op_in_unsafe_fn)]

use std::collections::HashMap;
#[cfg(target_arch = "wasm32")]
use std::ffi::c_void;

use bake_core::baked::{
    load_baked_with_params, BakedError, BakedHeader, BAKED_MAGIC, BAKED_VERSION, HEADER_SIZE,
    NODE_ROW_SIZE,
};
use bake_core::controls::ControlKind;
use bake_core::doc::{apply_text_transform, CommitStats, Doc, HostCallbacks};
use bake_core::node::{list_slot_offset, Node};
use bake_core::sticky::{POSITION_FIXED, POSITION_STICKY};
use bake_core::style::{Frame, Transform2D};
use bake_core::style_keys::{
    STYLE_KEY_NAMES_C, STYLE_SCHEMA_VERSION, UNIT_AUTO, UNIT_DEG, UNIT_EM, UNIT_FR, UNIT_PERCENT,
    UNIT_POINT, UNIT_RAD, UNIT_REM, UNIT_UNSET, UNIT_VH, UNIT_VW,
};
use bake_core::tags::{
    Tag, KIND_TABLE_VERSION, TAG_NAMES_C, VIEW_KIND_CONTROL, VIEW_KIND_CUSTOM, VIEW_KIND_HEADER,
    VIEW_KIND_IMAGE, VIEW_KIND_INPUT, VIEW_KIND_LIST, VIEW_KIND_SCROLL, VIEW_KIND_SVG,
    VIEW_KIND_TABBAR, VIEW_KIND_TEXT, VIEW_KIND_TEXTAREA, VIEW_KIND_VIDEO,
};
use serde::Serialize;

const PARAM_SENTINEL_START: &str = "\u{001E}bn:param:";
const PARAM_SENTINEL_SEP: char = '\u{001F}';
const PARAM_SENTINEL_END: char = '\u{001E}';

#[cfg(target_arch = "wasm32")]
#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn env_measure_text(
        ptr: *const u8,
        len: usize,
        font_size: f32,
        weight: u32,
        max_lines: u32,
        max_w: f32,
        out_w: *mut f32,
        out_h: *mut f32,
    );
}

#[cfg(target_arch = "wasm32")]
unsafe extern "C" fn wasm_measure_text(
    _ctx: *mut c_void,
    utf8: *const u8,
    len: usize,
    font_size: f32,
    weight: u16,
    max_lines: u8,
    max_w: f32,
    out_w: *mut f32,
    out_h: *mut f32,
) {
    env_measure_text(
        utf8,
        len,
        font_size,
        weight as u32,
        max_lines as u32,
        max_w,
        out_w,
        out_h,
    );
}

fn studio_host_callbacks() -> HostCallbacks {
    #[cfg_attr(not(target_arch = "wasm32"), allow(unused_mut))]
    let mut cb = HostCallbacks::default();
    #[cfg(target_arch = "wasm32")]
    {
        cb.measure_text = Some(wasm_measure_text);
    }
    cb
}

pub struct StudioSession {
    doc: Box<Doc>,
    raw_bytes: Vec<u8>,
    header: Option<BakedHeader>,
    embedded_css: String,
    detected_params: Vec<DetectedParam>,
    last_stats: CommitStats,
    node_ptrs: HashMap<u32, *mut Node>,
    snapshot_json: Vec<u8>,
    last_error: Vec<u8>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectedParam {
    pub key: String,
    pub fallback: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct HeaderDto {
    magic: &'static str,
    version: u16,
    flags: u16,
    node_count: u32,
    style_schema: u16,
    kind_table: u16,
    hbc_identity: String,
    ref_width: f32,
    ref_height: f32,
    nodes_offset: u32,
    styles_offset: u32,
    floats_offset: u32,
    float_count: u32,
    strings_offset: u32,
    strings_len: u32,
    style_count: u32,
    css_offset: u32,
    css_len: u32,
    total_bytes: usize,
    detected_params: Vec<DetectedParam>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ViewportDto {
    width: f32,
    height: f32,
    dpr: f32,
    dark_mode: bool,
    rtl: bool,
    safe_insets: [f32; 4],
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct StatsDto {
    nodes_visited: u32,
    live_nodes: u32,
    paint_count: usize,
    css_bytes: usize,
    content_height: f32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct FrameDto {
    x: f32,
    y: f32,
    w: f32,
    h: f32,
}

impl From<Frame> for FrameDto {
    fn from(f: Frame) -> Self {
        Self {
            x: clean_f32(f.x),
            y: clean_f32(f.y),
            w: clean_f32(f.w),
            h: clean_f32(f.h),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TransformDto {
    a: f32,
    b: f32,
    c: f32,
    d: f32,
    tx: f32,
    ty: f32,
    is_identity: bool,
}

impl From<Transform2D> for TransformDto {
    fn from(t: Transform2D) -> Self {
        Self {
            a: clean_f32(t.a),
            b: clean_f32(t.b),
            c: clean_f32(t.c),
            d: clean_f32(t.d),
            tx: clean_f32(t.tx),
            ty: clean_f32(t.ty),
            is_identity: t.is_identity(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ShadowDto {
    color_argb: u32,
    offset_x: f32,
    offset_y: f32,
    radius: f32,
    opacity: f32,
    elevation: f32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct GradientDto {
    angle_deg: f32,
    colors: Vec<u32>,
    stops: Vec<f32>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct BgImageDto {
    url: String,
    size_mode: u8,
    repeat_mode: u8,
    width_auto: bool,
    height_auto: bool,
    width_pct: f32,
    width_px: f32,
    height_pct: f32,
    height_px: f32,
    pos_x_pct: f32,
    pos_x_px: f32,
    pos_y_pct: f32,
    pos_y_px: f32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum PaintContentDto {
    Box,
    #[serde(rename_all = "camelCase")]
    Text {
        text: String,
        color_argb: u32,
        font_size: f32,
        font_weight: u16,
        italic: bool,
        line_height: f32,
        text_align: u8,
        max_lines: u8,
        ellipsis: bool,
        text_decoration: u8,
        letter_spacing: f32,
        white_space: u8,
        word_break: u8,
        overflow_wrap: u8,
        insets: [f32; 4],
    },
    #[serde(rename_all = "camelCase")]
    Svg {
        xml: String,
        color_argb: u32,
    },
    #[serde(rename_all = "camelCase")]
    Image {
        src: String,
        object_fit: u8,
        pos_x_pct: f32,
        pos_x_px: f32,
        pos_y_pct: f32,
        pos_y_px: f32,
        insets: [f32; 4],
    },
    #[serde(rename_all = "camelCase")]
    Chart {
        points: Vec<f32>,
        line_color_argb: u32,
    },
    #[serde(rename_all = "camelCase")]
    Control {
        control_kind: &'static str,
        value: String,
        placeholder: String,
        checked: bool,
        disabled: bool,
        secure: bool,
        numeric_value: f64,
        min: f64,
        max: f64,
        color_argb: u32,
        font_size: f32,
        font_weight: u16,
        text_align: u8,
        letter_spacing: f32,
        insets: [f32; 4],
        appearance_auto: bool,
    },
    #[serde(rename_all = "camelCase")]
    Header {
        payload: String,
    },
    #[serde(rename_all = "camelCase")]
    TabBar {
        payload: String,
    },
    #[serde(rename_all = "camelCase")]
    SwiftUi {
        payload: String,
    },
    #[serde(rename_all = "camelCase")]
    Custom {
        type_id: u32,
        payload: String,
        floats: Vec<f32>,
    },
    #[serde(rename_all = "camelCase")]
    Video {
        payload: String,
    },
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PaintRecordDto {
    node_id: u32,
    tag: &'static str,
    view_kind: u32,
    bounds: FrameDto,
    world_box: FrameDto,
    transform: TransformDto,
    clip_rect: Option<FrameDto>,
    content_clip: Option<FrameDto>,
    bg_argb: u32,
    bg_image: Option<BgImageDto>,
    gradient: Option<GradientDto>,
    radius: [f32; 4],
    border_widths: [f32; 4],
    border_colors: [u32; 4],
    border_style: u8,
    background_clip: u8,
    opacity: f32,
    shadow: Option<ShadowDto>,
    filter_blur: f32,
    backdrop_blur: f32,
    z_index: i32,
    handlers: u32,
    content: PaintContentDto,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct InlineStyleDto {
    key: String,
    unit: &'static str,
    value: f64,
    formatted: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ComputedSummaryDto {
    display: &'static str,
    position: &'static str,
    flex_direction: &'static str,
    overflow_x: &'static str,
    overflow_y: &'static str,
    bg_argb: u32,
    color_argb: u32,
    font_size: f32,
    font_weight: u16,
    line_height: f32,
    opacity: f32,
    z_index: i32,
    radius: [f32; 4],
    border_widths: [f32; 4],
    padding: [f32; 4],
    margin: [f32; 4],
    hidden: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TreeNodeDto {
    id: u32,
    parent_id: Option<u32>,
    tag: &'static str,
    view_kind: &'static str,
    classes: Vec<String>,
    text: Option<String>,
    image_src: Option<String>,
    custom_type_id: u32,
    custom_payload: Option<String>,
    floats_count: usize,
    handlers: Vec<&'static str>,
    frame: FrameDto,
    world_frame: FrameDto,
    scroll: [f32; 2],
    scrollable: bool,
    computed: ComputedSummaryDto,
    inline_styles: Vec<InlineStyleDto>,
    children: Vec<TreeNodeDto>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ScrollContainerDto {
    node_id: u32,
    bounds: FrameDto,
    scroll_x: f32,
    scroll_y: f32,
    content_w: f32,
    content_h: f32,
    max_scroll_x: f32,
    max_scroll_y: f32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct StudioSnapshotDto {
    header: Option<HeaderDto>,
    viewport: ViewportDto,
    stats: StatsDto,
    root_bg_argb: u32,
    root_scroll: [f32; 2],
    scroll_containers: Vec<ScrollContainerDto>,
    css: String,
    tree: Vec<TreeNodeDto>,
    paint: Vec<PaintRecordDto>,
}

fn clean_f32(v: f32) -> f32 {
    if v.is_finite() { v } else { 0.0 }
}

fn tag_name(tag: Tag) -> &'static str {
    TAG_NAMES_C
        .get(tag as usize)
        .and_then(|s| s.to_str().ok())
        .unwrap_or("View")
}

fn view_kind_name(vk: u32) -> &'static str {
    match vk {
        0 => "View",
        1 => "Text",
        2 => "Scroll",
        3 => "List",
        4 => "Image",
        5 => "Svg",
        6 => "Input",
        7 => "Textarea",
        8 => "Control",
        9 => "Custom",
        10 => "Header",
        11 => "TabBar",
        12 => "Modal",
        13 => "Video",
        _ => "View",
    }
}

fn display_name(code: u8) -> &'static str {
    match code {
        0 => "flex",
        1 => "block",
        2 => "grid",
        3 => "none",
        4 => "inline",
        5 => "inline-block",
        6 => "inline-flex",
        7 => "contents",
        _ => "flex",
    }
}

fn position_name(code: u8) -> &'static str {
    match code {
        0 => "static",
        1 => "relative",
        2 => "absolute",
        3 => "fixed",
        4 => "sticky",
        _ => "static",
    }
}

fn flex_dir_name(code: u8) -> &'static str {
    match code {
        0 => "row",
        1 => "column",
        2 => "row-reverse",
        3 => "column-reverse",
        _ => "row",
    }
}

fn overflow_name(code: u8) -> &'static str {
    match code {
        0 => "visible",
        1 => "hidden",
        2 => "scroll",
        3 => "clip",
        _ => "visible",
    }
}

fn control_kind_name(kind: ControlKind) -> &'static str {
    match kind {
        ControlKind::TextInput => "text-input",
        ControlKind::TextArea => "textarea",
        ControlKind::Checkbox => "checkbox",
        ControlKind::Radio => "radio",
        ControlKind::Toggle => "toggle",
        ControlKind::Slider => "slider",
        ControlKind::Select => "select",
        ControlKind::Progress => "progress",
        ControlKind::Meter => "meter",
        ControlKind::Spinner => "spinner",
        ControlKind::Date => "date",
        ControlKind::Time => "time",
        ControlKind::DateTime => "datetime",
        ControlKind::Color => "color",
        ControlKind::None => "none",
    }
}

fn unit_name(unit: u8) -> &'static str {
    match unit {
        UNIT_POINT => "px",
        UNIT_PERCENT => "%",
        UNIT_AUTO => "auto",
        UNIT_UNSET => "unset",
        UNIT_FR => "fr",
        UNIT_VW => "vw",
        UNIT_VH => "vh",
        UNIT_EM => "em",
        UNIT_REM => "rem",
        UNIT_DEG => "deg",
        UNIT_RAD => "rad",
        _ => "?",
    }
}

fn is_color_key(key: u16) -> bool {
    matches!(key, 50 | 64 | 65 | 66 | 67 | 68 | 71 | 74 | 95 | 109)
}

fn format_argb_hex(argb: u32) -> String {
    let a = (argb >> 24) & 0xFF;
    let r = (argb >> 16) & 0xFF;
    let g = (argb >> 8) & 0xFF;
    let b = argb & 0xFF;
    if a == 255 {
        format!("#{r:02x}{g:02x}{b:02x}")
    } else {
        format!("#{r:02x}{g:02x}{b:02x}{a:02x}")
    }
}

fn format_style_value(key: u16, unit: u8, value: f64) -> String {
    if unit == UNIT_AUTO {
        return "auto".to_owned();
    }
    if is_color_key(key) {
        return format_argb_hex(value as u32);
    }
    let suffix = unit_name(unit);
    if (value - value.round()).abs() < 1e-4 {
        format!("{}{}", value.round() as i64, if suffix == "px" { "px" } else { suffix })
    } else {
        format!("{value:.2}{suffix}")
    }
}

fn decode_handlers(mask: u32) -> Vec<&'static str> {
    const FLAGS: &[(u32, &str)] = &[
        (1 << 0, "press"),
        (1 << 1, "scroll"),
        (1 << 2, "input"),
        (1 << 3, "change"),
        (1 << 4, "focus"),
        (1 << 5, "blur"),
        (1 << 6, "key"),
        (1 << 7, "pointer"),
        (1 << 8, "submit"),
        (1 << 9, "layout"),
        (1 << 10, "load"),
        (1 << 11, "animation"),
        (1 << 12, "transition"),
        (1 << 13, "dismiss"),
        (1 << 14, "touch-none"),
        (1 << 15, "touch-pan-x"),
        (1 << 16, "touch-pan-y"),
        (1 << 17, "wheel"),
    ];
    FLAGS
        .iter()
        .filter_map(|&(bit, name)| ((mask & bit) != 0).then_some(name))
        .collect()
}

fn scan_detected_params(strings: &str) -> Vec<DetectedParam> {
    let mut out: Vec<DetectedParam> = Vec::new();
    let mut rest = strings;
    while let Some(start_idx) = rest.find(PARAM_SENTINEL_START) {
        let after = &rest[start_idx + PARAM_SENTINEL_START.len()..];
        let Some(end_idx) = after.find(PARAM_SENTINEL_END) else {
            break;
        };
        let body = &after[..end_idx];
        let (key, fallback) = match body.find(PARAM_SENTINEL_SEP) {
            Some(sep) => (&body[..sep], &body[sep + PARAM_SENTINEL_SEP.len_utf8()..]),
            None => (body, ""),
        };
        if !key.is_empty() && !out.iter().any(|p| p.key == key) {
            out.push(DetectedParam {
                key: key.to_owned(),
                fallback: fallback.to_owned(),
            });
        }
        rest = &after[end_idx + PARAM_SENTINEL_END.len_utf8()..];
    }
    out
}

fn intersect(a: Frame, b: Frame) -> Frame {
    let x1 = a.x.max(b.x);
    let y1 = a.y.max(b.y);
    let x2 = (a.x + a.w).min(b.x + b.w);
    let y2 = (a.y + a.h).min(b.y + b.h);
    Frame {
        x: x1,
        y: y1,
        w: (x2 - x1).max(0.0),
        h: (y2 - y1).max(0.0),
    }
}

fn transform_aabb(w: f32, h: f32, m: Transform2D) -> Frame {
    let map = |x: f32, y: f32| (m.a * x + m.c * y + m.tx, m.b * x + m.d * y + m.ty);
    let pts = [map(0.0, 0.0), map(w, 0.0), map(w, h), map(0.0, h)];
    let mut min_x = f32::INFINITY;
    let mut min_y = f32::INFINITY;
    let mut max_x = f32::NEG_INFINITY;
    let mut max_y = f32::NEG_INFINITY;
    for (x, y) in pts {
        min_x = min_x.min(x);
        min_y = min_y.min(y);
        max_x = max_x.max(x);
        max_y = max_y.max(y);
    }
    Frame {
        x: min_x,
        y: min_y,
        w: (max_x - min_x).max(0.0),
        h: (max_y - min_y).max(0.0),
    }
}

unsafe fn sort_by_z(children: &[*mut Node]) -> Vec<*mut Node> {
    let mut indexed: Vec<(i32, u8, usize, *mut Node)> = children
        .iter()
        .enumerate()
        .map(|(i, &c)| {
            let z = (*c).computed.z_index;
            let sticky_rank = u8::from(
                z == 0 && matches!((*c).computed.position, POSITION_STICKY | POSITION_FIXED),
            );
            (z, sticky_rank, i, c)
        })
        .collect();
    indexed.sort_by_key(|&(z, sticky_rank, i, _)| (z, sticky_rank, i));
    indexed.into_iter().map(|(_, _, _, c)| c).collect()
}

fn resolve_dim_px(dim: bake_core::style::Dim, ref_size: f32) -> f32 {
    match dim {
        bake_core::style::Dim::Point(v) => v,
        bake_core::style::Dim::Percent(p) => p * ref_size * 0.01,
        bake_core::style::Dim::Calc(px, pct) => px + pct * ref_size * 0.01,
        bake_core::style::Dim::Auto => 0.0,
    }
}

/// Append-only backward-compat upgrade for Bake Studio previewing older `.baked` files:
/// `KIND_TABLE_VERSION` 2 -> 3 only appended `Tag::Legend = 70` (tags `0..=69` are identical).
/// Native production hosts remain strictly fail-closed in `bake-core`; Studio verifies every node's
/// raw tag is `< 70` before up-versioning an in-memory copy so user-dropped v2 files still open.
fn try_upgrade_compat_kind_table(bytes: &[u8]) -> Option<Vec<u8>> {
    if KIND_TABLE_VERSION != 3 || bytes.len() < HEADER_SIZE {
        return None;
    }
    let magic = u32::from_le_bytes(bytes[0..4].try_into().ok()?);
    let version = u16::from_le_bytes(bytes[4..6].try_into().ok()?);
    let node_count = u32::from_le_bytes(bytes[8..12].try_into().ok()?) as usize;
    let style_schema = u16::from_le_bytes(bytes[12..14].try_into().ok()?);
    let kind_table = u16::from_le_bytes(bytes[14..16].try_into().ok()?);
    let nodes_offset = u32::from_le_bytes(bytes[32..36].try_into().ok()?) as usize;

    if magic != BAKED_MAGIC
        || version != BAKED_VERSION
        || style_schema != STYLE_SCHEMA_VERSION
        || kind_table != 2
        || (nodes_offset & 3) != 0
        || nodes_offset < HEADER_SIZE
    {
        return None;
    }
    let nodes_end = nodes_offset.checked_add(node_count.checked_mul(NODE_ROW_SIZE)?)?;
    if nodes_end > bytes.len() {
        return None;
    }
    // Every tag in v2 must be within 0..=69 (Tag::Legend = 70 was added in v3).
    const V2_TAG_COUNT: u8 = 70;
    for i in 0..node_count {
        if bytes[nodes_offset + i * NODE_ROW_SIZE] >= V2_TAG_COUNT {
            return None;
        }
    }
    let mut upgraded = bytes.to_vec();
    upgraded[14..16].copy_from_slice(&KIND_TABLE_VERSION.to_le_bytes());
    Some(upgraded)
}

impl StudioSession {
    pub fn new() -> Self {
        Self {
            doc: Doc::new(studio_host_callbacks(), std::ptr::null_mut()),
            raw_bytes: Vec::new(),
            header: None,
            embedded_css: String::new(),
            detected_params: Vec::new(),
            last_stats: CommitStats::default(),
            node_ptrs: HashMap::new(),
            snapshot_json: Vec::new(),
            last_error: Vec::new(),
        }
    }

    pub fn load_baked(&mut self, bytes: &[u8], params_str: Option<&str>) -> Result<BakedHeader, BakedError> {
        let mut next_doc = Doc::new(studio_host_callbacks(), std::ptr::null_mut());
        let (effective_bytes, header) = match load_baked_with_params(&mut next_doc, bytes, None, params_str) {
            Ok(header) => (std::borrow::Cow::Borrowed(bytes), header),
            Err(BakedError::BadKindTable) => {
                if let Some(upgraded) = try_upgrade_compat_kind_table(bytes) {
                    next_doc = Doc::new(studio_host_callbacks(), std::ptr::null_mut());
                    let header = load_baked_with_params(&mut next_doc, &upgraded, None, params_str)?;
                    (std::borrow::Cow::Owned(upgraded), header)
                } else {
                    return Err(BakedError::BadKindTable);
                }
            }
            Err(err) => return Err(err),
        };
        let bytes = effective_bytes.as_ref();

        let css = if header.css_len > 0 {
            let start = header.css_offset as usize;
            let end = start + header.css_len as usize;
            std::str::from_utf8(&bytes[start..end]).unwrap_or("").to_owned()
        } else {
            String::new()
        };

        let detected_params = if header.strings_len > 0 {
            let start = header.strings_offset as usize;
            let end = start + header.strings_len as usize;
            std::str::from_utf8(&bytes[start..end])
                .map(scan_detected_params)
                .unwrap_or_default()
        } else {
            Vec::new()
        };

        self.doc = next_doc;
        self.raw_bytes = bytes.to_vec();
        self.header = Some(header);
        self.embedded_css = css;
        self.detected_params = detected_params;
        self.last_error.clear();
        Ok(header)
    }

    pub fn commit_and_snapshot(
        &mut self,
        width: f32,
        height: f32,
        dpr: f32,
        dark_mode: bool,
        rtl: bool,
        safe_insets: [f32; 4],
    ) -> Result<(), String> {
        unsafe {
            self.doc.set_environment(dark_mode, dpr.max(1.0), rtl, "en");
            self.doc
                .set_root_insets(safe_insets[0], safe_insets[1], safe_insets[2], safe_insets[3]);
            self.last_stats = self.doc.commit(width.max(1.0), height.max(1.0));
        }
        self.rebuild_snapshot()
    }

    pub fn set_scroll(&mut self, node_id: u32, sx: f32, sy: f32) -> Result<(), String> {
        unsafe {
            let target = if node_id == 0 {
                self.doc.root
            } else if let Some(&ptr) = self.node_ptrs.get(&node_id) {
                ptr
            } else {
                return Ok(());
            };
            if !target.is_null() && !(*target).removed {
                self.doc.set_scroll_offset(target, sx.max(0.0), sy.max(0.0));
            }
        }
        self.rebuild_snapshot()
    }

    pub fn rebuild_snapshot(&mut self) -> Result<(), String> {
        unsafe {
            let mut next_id: u32 = 1;
            let mut ptr_to_id: HashMap<usize, u32> = HashMap::new();
            let mut id_to_ptr: HashMap<u32, *mut Node> = HashMap::new();
            let mut world_frames: HashMap<usize, Frame> = HashMap::new();

            if !self.doc.root.is_null() {
                assign_ids(self.doc.root, &mut next_id, &mut ptr_to_id, &mut id_to_ptr);
            }

            let mut paint: Vec<PaintRecordDto> = Vec::new();
            let mut chrome: Vec<PaintRecordDto> = Vec::new();
            let mut scroll_containers: Vec<ScrollContainerDto> = Vec::new();
            let mut max_content_x = self.doc.viewport_w;
            let mut max_content_y = self.doc.viewport_h;

            let vp = Frame {
                x: 0.0,
                y: 0.0,
                w: self.doc.viewport_w,
                h: self.doc.viewport_h,
            };

            let (root_sx, root_sy) = if self.doc.root.is_null() {
                (0.0, 0.0)
            } else {
                ((*self.doc.root).scroll_x, (*self.doc.root).scroll_y)
            };

            let root_transform = Transform2D {
                a: 1.0,
                b: 0.0,
                c: 0.0,
                d: 1.0,
                tx: -root_sx,
                ty: -root_sy,
            };

            if !self.doc.root.is_null() {
                let ordered = sort_by_z(&(*self.doc.root).children);
                for child in ordered {
                    visit_paint(
                        &self.doc,
                        child,
                        root_transform,
                        (root_sx, root_sy),
                        (root_sx, root_sy),
                        (self.doc.viewport_w, self.doc.viewport_h),
                        Some(vp),
                        1.0,
                        false,
                        &ptr_to_id,
                        &mut world_frames,
                        &mut max_content_x,
                        &mut max_content_y,
                        &mut scroll_containers,
                        &mut paint,
                        &mut chrome,
                    );
                }
            }
            paint.extend(chrome);

            // Push root scroll container last (deepest nested containers sit earlier so hit-test prefers them)
            scroll_containers.reverse();
            let root_max_x = (max_content_x - self.doc.viewport_w).max(0.0);
            let root_max_y = (max_content_y - self.doc.viewport_h).max(0.0);
            if root_max_x > 1.0 || root_max_y > 1.0 {
                scroll_containers.push(ScrollContainerDto {
                    node_id: 0,
                    bounds: vp.into(),
                    scroll_x: clean_f32(root_sx),
                    scroll_y: clean_f32(root_sy),
                    content_w: clean_f32(max_content_x),
                    content_h: clean_f32(max_content_y),
                    max_scroll_x: clean_f32(root_max_x),
                    max_scroll_y: clean_f32(root_max_y),
                });
            }

            let tree = if self.doc.root.is_null() {
                Vec::new()
            } else {
                (*self.doc.root)
                    .children
                    .iter()
                    .filter(|&&c| !c.is_null() && !(*c).removed)
                    .map(|&c| build_tree_dto(&self.doc, c, None, &ptr_to_id, &world_frames))
                    .collect()
            };

            let root_bg_argb = if !self.doc.root.is_null() {
                let c = (*self.doc.root).computed.background_color;
                if (c >> 24) != 0 {
                    c
                } else {
                    self.doc.css.root_background_argb()
                }
            } else {
                0
            };

            let header_dto = self.header.map(|h| HeaderDto {
                magic: "BN2B",
                version: 2,
                flags: h.flags,
                node_count: h.node_count,
                style_schema: h.style_schema,
                kind_table: h.kind_table,
                hbc_identity: format!("0x{:016x}", h.hbc_identity),
                ref_width: clean_f32(h.ref_width),
                ref_height: clean_f32(h.ref_height),
                nodes_offset: h.nodes_offset,
                styles_offset: h.styles_offset,
                floats_offset: h.floats_offset,
                float_count: h.float_count,
                strings_offset: h.strings_offset,
                strings_len: h.strings_len,
                style_count: h.style_count,
                css_offset: h.css_offset,
                css_len: h.css_len,
                total_bytes: self.raw_bytes.len(),
                detected_params: self.detected_params.clone(),
            });

            let snapshot = StudioSnapshotDto {
                header: header_dto,
                viewport: ViewportDto {
                    width: clean_f32(self.doc.viewport_w),
                    height: clean_f32(self.doc.viewport_h),
                    dpr: clean_f32(self.doc.dpr),
                    dark_mode: self.doc.dark_mode,
                    rtl: self.doc.rtl,
                    safe_insets: self.doc.safe_insets.map(clean_f32),
                },
                stats: StatsDto {
                    nodes_visited: self.last_stats.nodes_visited,
                    live_nodes: self.doc.live_nodes,
                    paint_count: paint.len(),
                    css_bytes: self.embedded_css.len(),
                    content_height: clean_f32(max_content_y.max(self.doc.viewport_h)),
                },
                root_bg_argb,
                root_scroll: [clean_f32(root_sx), clean_f32(root_sy)],
                scroll_containers,
                css: self.embedded_css.clone(),
                tree,
                paint,
            };

            self.node_ptrs = id_to_ptr;
            self.snapshot_json =
                serde_json::to_vec(&snapshot).map_err(|e| format!("serialize error: {e}"))?;
            Ok(())
        }
    }

    pub fn snapshot_bytes(&self) -> &[u8] {
        &self.snapshot_json
    }
}

impl Default for StudioSession {
    fn default() -> Self {
        Self::new()
    }
}

unsafe fn assign_ids(
    node: *mut Node,
    next_id: &mut u32,
    ptr_to_id: &mut HashMap<usize, u32>,
    id_to_ptr: &mut HashMap<u32, *mut Node>,
) {
    if node.is_null() || (*node).removed {
        return;
    }
    if !(*node).is_root {
        let id = *next_id;
        *next_id += 1;
        ptr_to_id.insert(node as usize, id);
        id_to_ptr.insert(id, node);
    }
    for &c in &(*node).children {
        assign_ids(c, next_id, ptr_to_id, id_to_ptr);
    }
}

unsafe fn measure_scroll_content(node: *const Node) -> (f32, f32) {
    let n = &*node;
    let raw = n.applied.frame.unwrap_or_default();
    let mut cw = raw.w;
    let mut ch = raw.h;
    if n.effective_view_kind() == VIEW_KIND_LIST && n.computed.list_item_height > 0.0 {
        let count = n.computed.list_item_count.max(n.children.len() as u32) as f32;
        let extent = count * n.computed.list_item_height;
        if n.computed.list_horizontal {
            cw = cw.max(extent);
        } else {
            ch = ch.max(extent);
        }
    }
    for &c in &n.children {
        if c.is_null() || (*c).removed || (*c).computed.is_hidden() {
            continue;
        }
        let cf = (*c).applied.frame.unwrap_or_default();
        let (sdx, sdy) = list_slot_offset(c);
        cw = cw.max(cf.x + sdx + cf.w);
        ch = ch.max(cf.y + sdy + cf.h);
    }
    (cw, ch)
}

#[allow(clippy::too_many_arguments)]
unsafe fn visit_paint(
    doc: &Doc,
    node: *mut Node,
    parent_transform: Transform2D,
    acc_scroll: (f32, f32),
    nearest_scroll: (f32, f32),
    nearest_scroll_vp: (f32, f32),
    clip: Option<Frame>,
    parent_opacity: f32,
    inside_clipped_ancestor: bool,
    ptr_to_id: &HashMap<usize, u32>,
    world_frames: &mut HashMap<usize, Frame>,
    max_content_x: &mut f32,
    max_content_y: &mut f32,
    scroll_containers: &mut Vec<ScrollContainerDto>,
    out: &mut Vec<PaintRecordDto>,
    chrome_out: &mut Vec<PaintRecordDto>,
) {
    let n = &*node;
    if n.removed || n.computed.is_hidden() {
        return;
    }
    let opacity = (parent_opacity * n.computed.opacity).clamp(0.0, 1.0);
    if opacity <= 0.0 {
        return;
    }
    let node_id = *ptr_to_id.get(&(node as usize)).unwrap_or(&0);
    let vp = Frame {
        x: 0.0,
        y: 0.0,
        w: doc.viewport_w,
        h: doc.viewport_h,
    };
    let root_sy = if doc.root.is_null() { 0.0 } else { (*doc.root).scroll_y };
    let vk = n.effective_view_kind();

    if vk == VIEW_KIND_HEADER {
        let payload = n
            .custom
            .as_ref()
            .and_then(|c| c.payload.as_deref())
            .unwrap_or("")
            .to_owned();
        if payload.contains("\"hidden\":true") {
            return;
        }
        let raw_f = n.applied.frame.unwrap_or_default();
        let large = payload.contains("\"largeTitle\":true");
        let transparent = payload.contains("\"transparent\":true");
        let vis_h = if transparent {
            if large && root_sy < 24.0 { 56.0 } else { 44.0 }
        } else if raw_f.h > 0.0 {
            if large && root_sy >= 24.0 { 44.0 } else { raw_f.h }
        } else {
            44.0
        };
        let bar_bounds = Frame {
            x: 0.0,
            y: 0.0,
            w: doc.viewport_w,
            h: vis_h,
        };
        world_frames.insert(node as usize, bar_bounds);
        chrome_out.push(PaintRecordDto {
            node_id,
            tag: tag_name(n.kind),
            view_kind: vk,
            bounds: bar_bounds.into(),
            world_box: bar_bounds.into(),
            transform: Transform2D::IDENTITY.into(),
            clip_rect: Some(vp.into()),
            content_clip: None,
            bg_argb: 0,
            bg_image: None,
            gradient: None,
            radius: [0.0; 4],
            border_widths: [0.0; 4],
            border_colors: [0; 4],
            border_style: 0,
            background_clip: 0,
            opacity,
            shadow: None,
            filter_blur: 0.0,
            backdrop_blur: 0.0,
            z_index: 1000,
            handlers: n.handlers,
            content: PaintContentDto::Header { payload },
        });
        return;
    }

    if vk == VIEW_KIND_TABBAR {
        let payload = n
            .custom
            .as_ref()
            .and_then(|c| c.payload.as_deref())
            .unwrap_or("")
            .to_owned();
        if payload.contains("\"hidden\":true") {
            return;
        }
        let raw_f = n.applied.frame.unwrap_or_default();
        let bar_h = if raw_f.h > 0.0 { raw_f.h } else { 52.0 };
        let bar_bounds = Frame {
            x: 0.0,
            y: (doc.viewport_h - bar_h).max(0.0),
            w: doc.viewport_w,
            h: bar_h,
        };
        world_frames.insert(node as usize, bar_bounds);
        chrome_out.push(PaintRecordDto {
            node_id,
            tag: tag_name(n.kind),
            view_kind: vk,
            bounds: bar_bounds.into(),
            world_box: bar_bounds.into(),
            transform: Transform2D::IDENTITY.into(),
            clip_rect: Some(vp.into()),
            content_clip: None,
            bg_argb: 0,
            bg_image: None,
            gradient: None,
            radius: [0.0; 4],
            border_widths: [0.0; 4],
            border_colors: [0; 4],
            border_style: 0,
            background_clip: 0,
            opacity,
            shadow: None,
            filter_blur: 0.0,
            backdrop_blur: 0.0,
            z_index: 1000,
            handlers: n.handlers,
            content: PaintContentDto::TabBar { payload },
        });
        return;
    }

    let raw_f = n.applied.frame.unwrap_or_default();
    let (slot_dx, slot_dy) = list_slot_offset(node);
    let mut sticky_dx = slot_dx;
    let mut sticky_dy = slot_dy;
    let mut is_vp_fixed = false;

    if let Some(sc) = n.applied.sticky {
        if (sc.edge_mask & 16) != 0 {
            is_vp_fixed = true;
            sticky_dx += acc_scroll.0;
            sticky_dy += acc_scroll.1;
        } else {
            let (sdx, sdy) = sc.offset_for_scroll(
                nearest_scroll.0,
                nearest_scroll.1,
                nearest_scroll_vp.0,
                nearest_scroll_vp.1,
            );
            sticky_dx += sdx;
            sticky_dy += sdy;
        }
    }

    let t = n.computed.transform;
    let (opx, opy) = n.computed.transform_origin_pct(raw_f.w, raw_f.h);
    let ox = raw_f.w * (opx * 0.01);
    let oy = raw_f.h * (opy * 0.01);
    let local_mat = Transform2D {
        a: t.a,
        b: t.b,
        c: t.c,
        d: t.d,
        tx: raw_f.x + sticky_dx + t.tx + ox - (t.a * ox + t.c * oy),
        ty: raw_f.y + sticky_dy + t.ty + oy - (t.b * ox + t.d * oy),
    };
    let world_mat = Transform2D::multiply(parent_transform, local_mat);
    let world_box = transform_aabb(raw_f.w, raw_f.h, world_mat);
    world_frames.insert(node as usize, world_box);

    if !is_vp_fixed && !inside_clipped_ancestor {
        let doc_right = world_box.x + acc_scroll.0 + world_box.w;
        let doc_bottom = world_box.y + acc_scroll.1 + world_box.h;
        if doc_right.is_finite() && doc_right > *max_content_x {
            *max_content_x = doc_right;
        }
        if doc_bottom.is_finite() && doc_bottom > *max_content_y {
            *max_content_y = doc_bottom;
        }
    }

    let is_scrollable_node = vk == VIEW_KIND_SCROLL
        || vk == VIEW_KIND_LIST
        || n.computed.overflow_x == 2
        || n.computed.overflow_y == 2;
    if is_scrollable_node {
        let (cw, ch) = measure_scroll_content(node);
        let max_sx = (cw - raw_f.w).max(0.0);
        let max_sy = (ch - raw_f.h).max(0.0);
        if max_sx > 1.0 || max_sy > 1.0 {
            scroll_containers.push(ScrollContainerDto {
                node_id,
                bounds: world_box.into(),
                scroll_x: clean_f32(n.scroll_x),
                scroll_y: clean_f32(n.scroll_y),
                content_w: clean_f32(cw),
                content_h: clean_f32(ch),
                max_scroll_x: clean_f32(max_sx),
                max_scroll_y: clean_f32(max_sy),
            });
        }
    }

    let is_pure_translate = (world_mat.a - 1.0).abs() <= 1e-4
        && world_mat.b.abs() <= 1e-4
        && world_mat.c.abs() <= 1e-4
        && (world_mat.d - 1.0).abs() <= 1e-4;
    let is_axis_pos_scale = !is_pure_translate
        && world_mat.b.abs() <= 1e-4
        && world_mat.c.abs() <= 1e-4
        && world_mat.a > 0.0
        && world_mat.d > 0.0;

    let (record_bounds, record_transform) = if is_pure_translate {
        (
            Frame {
                x: world_mat.tx,
                y: world_mat.ty,
                w: raw_f.w,
                h: raw_f.h,
            },
            Transform2D::IDENTITY,
        )
    } else if is_axis_pos_scale {
        (
            Frame {
                x: world_mat.tx,
                y: world_mat.ty,
                w: raw_f.w * world_mat.a,
                h: raw_f.h * world_mat.d,
            },
            Transform2D {
                a: world_mat.a,
                b: 0.0,
                c: 0.0,
                d: world_mat.d,
                tx: 0.0,
                ty: 0.0,
            },
        )
    } else {
        (
            Frame {
                x: 0.0,
                y: 0.0,
                w: raw_f.w,
                h: raw_f.h,
            },
            world_mat,
        )
    };

    let effective_clip = if is_vp_fixed { Some(vp) } else { clip };

    let scale_x = if is_axis_pos_scale { world_mat.a } else { 1.0 };
    let scale_y = if is_axis_pos_scale { world_mat.d } else { 1.0 };
    let font_scale = (scale_x * scale_y).sqrt();

    let has_leaf_text = vk != VIEW_KIND_TEXT
        && vk != VIEW_KIND_INPUT
        && vk != VIEW_KIND_TEXTAREA
        && vk != VIEW_KIND_CONTROL
        && vk != VIEW_KIND_SVG
        && vk != VIEW_KIND_IMAGE
        && vk != VIEW_KIND_CUSTOM
        && vk != VIEW_KIND_VIDEO
        && n.children.is_empty()
        && n.text.as_deref().is_some_and(|t| !t.is_empty());

    let content = match vk {
        VIEW_KIND_TEXT => {
            let meta = n.applied.text_meta;
            let raw_text = n.text.as_deref().unwrap_or("");
            let tt_mode = meta.map_or(n.computed.inherited.text_transform, |m| m.text_transform);
            let transformed = apply_text_transform(raw_text, tt_mode).into_owned();
            let font_size =
                meta.map_or(n.computed.inherited.font_size, |m| m.font_size) * font_scale;
            let line_height =
                meta.map_or(n.computed.inherited.line_height, |m| m.line_height) * scale_y;
            let max_lines = meta.map_or(
                if n.computed.inherited.white_space == 1 {
                    1
                } else {
                    n.computed.number_of_lines
                },
                |m| m.max_lines,
            );
            let raw_insets = meta.map_or_else(
                || doc.layout.content_insets(n.layout_id),
                |m| [m.inset_top, m.inset_right, m.inset_bottom, m.inset_left],
            );
            PaintContentDto::Text {
                text: transformed,
                color_argb: meta.map_or(n.computed.inherited.color, |m| m.argb),
                font_size: clean_f32(font_size),
                font_weight: meta.map_or(n.computed.inherited.font_weight, |m| m.weight),
                italic: meta.map_or(n.computed.inherited.font_style != 0, |m| m.italic != 0),
                line_height: clean_f32(line_height),
                text_align: meta.map_or(n.computed.inherited.text_align, |m| m.text_align),
                max_lines,
                ellipsis: meta.map_or(
                    n.computed.text_overflow == 1 || n.computed.number_of_lines > 0,
                    |m| m.text_overflow == 1,
                ),
                text_decoration: meta.map_or(n.computed.text_decoration, |m| m.text_decoration),
                letter_spacing: clean_f32(
                    meta.map_or(n.computed.inherited.letter_spacing, |m| m.letter_spacing) * scale_x,
                ),
                white_space: n.computed.inherited.white_space,
                word_break: n.computed.inherited.word_break,
                overflow_wrap: n.computed.inherited.overflow_wrap,
                insets: [
                    clean_f32(raw_insets[0] * scale_y),
                    clean_f32(raw_insets[1] * scale_x),
                    clean_f32(raw_insets[2] * scale_y),
                    clean_f32(raw_insets[3] * scale_x),
                ],
            }
        }
        VIEW_KIND_SVG => PaintContentDto::Svg {
            xml: n
                .custom
                .as_ref()
                .and_then(|c| c.payload.as_deref())
                .unwrap_or("")
                .to_owned(),
            color_argb: n.computed.inherited.color,
        },
        VIEW_KIND_IMAGE => {
            if let Some((src, spec)) = &n.applied.image_spec {
                PaintContentDto::Image {
                    src: src.clone(),
                    object_fit: spec.object_fit,
                    pos_x_pct: clean_f32(spec.pos_x_pct),
                    pos_x_px: clean_f32(spec.pos_x_px * scale_x),
                    pos_y_pct: clean_f32(spec.pos_y_pct),
                    pos_y_px: clean_f32(spec.pos_y_px * scale_y),
                    insets: [
                        clean_f32(spec.inset_top * scale_y),
                        clean_f32(spec.inset_right * scale_x),
                        clean_f32(spec.inset_bottom * scale_y),
                        clean_f32(spec.inset_left * scale_x),
                    ],
                }
            } else {
                let raw_insets = doc.layout.content_insets(n.layout_id);
                PaintContentDto::Image {
                    src: n.image_src.as_deref().unwrap_or("").to_owned(),
                    object_fit: n.computed.object_fit,
                    pos_x_pct: clean_f32(n.computed.object_pos_x_pct),
                    pos_x_px: clean_f32(n.computed.object_pos_x_px * scale_x),
                    pos_y_pct: clean_f32(n.computed.object_pos_y_pct),
                    pos_y_px: clean_f32(n.computed.object_pos_y_px * scale_y),
                    insets: [
                        clean_f32(raw_insets[0] * scale_y),
                        clean_f32(raw_insets[1] * scale_x),
                        clean_f32(raw_insets[2] * scale_y),
                        clean_f32(raw_insets[3] * scale_x),
                    ],
                }
            }
        }
        VIEW_KIND_CONTROL | VIEW_KIND_INPUT | VIEW_KIND_TEXTAREA => {
            if let Some(ctrl) = &n.control {
                let raw_insets = doc.layout.content_insets(n.layout_id);
                PaintContentDto::Control {
                    control_kind: control_kind_name(ctrl.kind),
                    value: ctrl.value.clone(),
                    placeholder: ctrl.placeholder.clone(),
                    checked: ctrl.checked,
                    disabled: ctrl.disabled,
                    secure: ctrl.secure,
                    numeric_value: ctrl.numeric_value,
                    min: ctrl.min,
                    max: ctrl.max,
                    color_argb: n.computed.inherited.color,
                    font_size: clean_f32(n.computed.inherited.font_size * font_scale),
                    font_weight: n.computed.inherited.font_weight,
                    text_align: n.computed.inherited.text_align,
                    letter_spacing: clean_f32(n.computed.inherited.letter_spacing * scale_x),
                    insets: [
                        clean_f32(raw_insets[0] * scale_y),
                        clean_f32(raw_insets[1] * scale_x),
                        clean_f32(raw_insets[2] * scale_y),
                        clean_f32(raw_insets[3] * scale_x),
                    ],
                    appearance_auto: n.computed.appearance_auto,
                }
            } else {
                PaintContentDto::Box
            }
        }
        VIEW_KIND_CUSTOM | VIEW_KIND_VIDEO => {
            if n.kind == Tag::Chart {
                PaintContentDto::Chart {
                    points: n
                        .custom
                        .as_ref()
                        .and_then(|c| c.floats.as_deref())
                        .unwrap_or(&[])
                        .iter()
                        .copied()
                        .map(clean_f32)
                        .collect(),
                    line_color_argb: n.computed.line_color,
                }
            } else if n.kind == Tag::SwiftUi {
                PaintContentDto::SwiftUi {
                    payload: n
                        .custom
                        .as_ref()
                        .and_then(|c| c.payload.as_deref())
                        .unwrap_or("")
                        .to_owned(),
                }
            } else if vk == VIEW_KIND_VIDEO {
                PaintContentDto::Video {
                    payload: n
                        .custom
                        .as_ref()
                        .and_then(|c| c.payload.as_deref())
                        .unwrap_or("")
                        .to_owned(),
                }
            } else if let Some(c) = &n.custom {
                PaintContentDto::Custom {
                    type_id: c.type_id,
                    payload: c.payload.as_deref().unwrap_or("").to_owned(),
                    floats: c
                        .floats
                        .as_deref()
                        .unwrap_or(&[])
                        .iter()
                        .copied()
                        .map(clean_f32)
                        .collect(),
                }
            } else {
                PaintContentDto::Box
            }
        }
        _ if has_leaf_text => {
            let raw_text = n.text.as_deref().unwrap_or("");
            let transformed =
                apply_text_transform(raw_text, n.computed.inherited.text_transform).into_owned();
            let raw_insets = doc.layout.content_insets(n.layout_id);
            PaintContentDto::Text {
                text: transformed,
                color_argb: n.computed.inherited.color,
                font_size: clean_f32(n.computed.inherited.font_size * font_scale),
                font_weight: n.computed.inherited.font_weight,
                italic: n.computed.inherited.font_style != 0,
                line_height: clean_f32(n.computed.inherited.line_height * scale_y),
                text_align: if n.kind == Tag::Button {
                    1
                } else {
                    n.computed.inherited.text_align
                },
                max_lines: if n.computed.inherited.white_space == 1 {
                    1
                } else {
                    n.computed.number_of_lines
                },
                ellipsis: n.computed.text_overflow == 1 || n.computed.number_of_lines > 0,
                text_decoration: n.computed.text_decoration,
                letter_spacing: clean_f32(n.computed.inherited.letter_spacing * scale_x),
                white_space: n.computed.inherited.white_space,
                word_break: n.computed.inherited.word_break,
                overflow_wrap: n.computed.inherited.overflow_wrap,
                insets: [
                    clean_f32(raw_insets[0] * scale_y),
                    clean_f32(raw_insets[1] * scale_x),
                    clean_f32(raw_insets[2] * scale_y),
                    clean_f32(raw_insets[3] * scale_x),
                ],
            }
        }
        _ => PaintContentDto::Box,
    };

    let bg_image = n
        .applied
        .background_image
        .as_ref()
        .map(|(url, spec)| BgImageDto {
            url: url.clone(),
            size_mode: spec.size_mode,
            repeat_mode: spec.repeat_mode,
            width_auto: spec.width_auto != 0,
            height_auto: spec.height_auto != 0,
            width_pct: clean_f32(spec.width_pct),
            width_px: clean_f32(spec.width_px),
            height_pct: clean_f32(spec.height_pct),
            height_px: clean_f32(spec.height_px),
            pos_x_pct: clean_f32(spec.pos_x_pct),
            pos_x_px: clean_f32(spec.pos_x_px),
            pos_y_pct: clean_f32(spec.pos_y_pct),
            pos_y_px: clean_f32(spec.pos_y_px),
        });

    let gradient = if n.computed.gradient.is_active() {
        let count = (n.computed.gradient.stop_count as usize).min(4);
        Some(GradientDto {
            angle_deg: clean_f32(n.computed.gradient.angle_deg),
            colors: n.computed.gradient.colors[..count].to_vec(),
            stops: n.computed.gradient.stops[..count]
                .iter()
                .copied()
                .map(clean_f32)
                .collect(),
        })
    } else {
        None
    };

    let shadow = if n.computed.shadow.is_visible() {
        Some(ShadowDto {
            color_argb: n.computed.shadow.color_argb,
            offset_x: clean_f32(n.computed.shadow.offset_x * scale_x),
            offset_y: clean_f32(n.computed.shadow.offset_y * scale_y),
            radius: clean_f32(n.computed.shadow.radius * font_scale),
            opacity: clean_f32(n.computed.shadow.opacity),
            elevation: clean_f32(n.computed.shadow.elevation),
        })
    } else {
        None
    };

    let border_widths = [
        clean_f32(n.computed.border_width_top * scale_y),
        clean_f32(n.computed.border_width_right * scale_x),
        clean_f32(n.computed.border_width_bottom * scale_y),
        clean_f32(n.computed.border_width_left * scale_x),
    ];

    let content_clip = if n.computed.overflow_x != 0 || n.computed.overflow_y != 0 {
        let padding_box = if !is_pure_translate && !is_axis_pos_scale {
            world_box
        } else {
            let [bt, br, bb, bl] = border_widths;
            Frame {
                x: record_bounds.x + bl,
                y: record_bounds.y + bt,
                w: (record_bounds.w - bl - br).max(0.0),
                h: (record_bounds.h - bt - bb).max(0.0),
            }
        };
        Some(effective_clip.map_or(padding_box, |c| intersect(c, padding_box)).into())
    } else {
        None
    };

    out.push(PaintRecordDto {
        node_id,
        tag: tag_name(n.kind),
        view_kind: vk,
        bounds: record_bounds.into(),
        world_box: world_box.into(),
        transform: record_transform.into(),
        clip_rect: effective_clip.map(Into::into),
        content_clip,
        bg_argb: n.computed.background_color,
        bg_image,
        gradient,
        radius: [
            clean_f32(n.computed.border_radius_tl * font_scale),
            clean_f32(n.computed.border_radius_tr * font_scale),
            clean_f32(n.computed.border_radius_br * font_scale),
            clean_f32(n.computed.border_radius_bl * font_scale),
        ],
        border_widths,
        border_colors: [
            n.computed.border_color_top,
            n.computed.border_color_right,
            n.computed.border_color_bottom,
            n.computed.border_color_left,
        ],
        border_style: n.computed.border_style,
        background_clip: n.computed.background_clip,
        opacity: clean_f32(opacity),
        shadow,
        filter_blur: clean_f32(n.computed.filter_blur),
        backdrop_blur: clean_f32(n.computed.backdrop_blur),
        z_index: n.computed.z_index,
        handlers: n.applied.handlers.unwrap_or(n.handlers),
        content,
    });

    let next_clip =
        if n.computed.overflow_x != 0 || n.computed.overflow_y != 0 || vk == VIEW_KIND_LIST {
            Some(match effective_clip {
                Some(prev) => intersect(prev, world_box),
                None => world_box,
            })
        } else {
            effective_clip
        };

    let next_acc = if is_vp_fixed {
        (n.scroll_x, n.scroll_y)
    } else {
        (acc_scroll.0 + n.scroll_x, acc_scroll.1 + n.scroll_y)
    };
    let next_nearest = if vk == VIEW_KIND_SCROLL || vk == VIEW_KIND_LIST {
        (n.scroll_x, n.scroll_y)
    } else {
        nearest_scroll
    };
    let next_nearest_vp = if vk == VIEW_KIND_SCROLL || vk == VIEW_KIND_LIST {
        (raw_f.w, raw_f.h)
    } else {
        nearest_scroll_vp
    };

    let child_transform = Transform2D::multiply(
        world_mat,
        Transform2D {
            a: 1.0,
            b: 0.0,
            c: 0.0,
            d: 1.0,
            tx: -n.scroll_x,
            ty: -n.scroll_y,
        },
    );

    let child_clipped = inside_clipped_ancestor
        || n.computed.overflow_x != 0
        || n.computed.overflow_y != 0
        || vk == VIEW_KIND_LIST;

    let ordered = sort_by_z(&n.children);
    for child in ordered {
        visit_paint(
            doc,
            child,
            child_transform,
            next_acc,
            next_nearest,
            next_nearest_vp,
            next_clip,
            opacity,
            child_clipped,
            ptr_to_id,
            world_frames,
            max_content_x,
            max_content_y,
            scroll_containers,
            out,
            chrome_out,
        );
    }
}

unsafe fn build_tree_dto(
    doc: &Doc,
    node: *mut Node,
    parent_id: Option<u32>,
    ptr_to_id: &HashMap<usize, u32>,
    world_frames: &HashMap<usize, Frame>,
) -> TreeNodeDto {
    let n = &*node;
    let id = *ptr_to_id.get(&(node as usize)).unwrap_or(&0);
    let vk = n.effective_view_kind();
    let frame = n.applied.frame.unwrap_or_default();
    let world_frame = world_frames.get(&(node as usize)).copied().unwrap_or(frame);
    let ref_w = frame.w.max(doc.viewport_w);

    let inline_styles = n
        .style
        .entries
        .iter()
        .filter(|e| e.unit != UNIT_UNSET)
        .map(|e| {
            let key = STYLE_KEY_NAMES_C
                .get(e.key as usize)
                .and_then(|s| s.to_str().ok())
                .unwrap_or("unknown")
                .to_owned();
            InlineStyleDto {
                key,
                unit: unit_name(e.unit),
                value: if e.value.is_finite() { e.value } else { 0.0 },
                formatted: format_style_value(e.key, e.unit, e.value),
            }
        })
        .collect();

    let computed = ComputedSummaryDto {
        display: display_name(n.computed.display),
        position: position_name(n.computed.position),
        flex_direction: flex_dir_name(n.computed.flex_direction),
        overflow_x: overflow_name(n.computed.overflow_x),
        overflow_y: overflow_name(n.computed.overflow_y),
        bg_argb: n.computed.background_color,
        color_argb: n.computed.inherited.color,
        font_size: clean_f32(n.computed.inherited.font_size),
        font_weight: n.computed.inherited.font_weight,
        line_height: clean_f32(n.computed.inherited.line_height),
        opacity: clean_f32(n.computed.opacity),
        z_index: n.computed.z_index,
        radius: [
            clean_f32(n.computed.border_radius_tl),
            clean_f32(n.computed.border_radius_tr),
            clean_f32(n.computed.border_radius_br),
            clean_f32(n.computed.border_radius_bl),
        ],
        border_widths: [
            clean_f32(n.computed.border_width_top),
            clean_f32(n.computed.border_width_right),
            clean_f32(n.computed.border_width_bottom),
            clean_f32(n.computed.border_width_left),
        ],
        padding: [
            clean_f32(resolve_dim_px(n.computed.padding_top, ref_w)),
            clean_f32(resolve_dim_px(n.computed.padding_right, ref_w)),
            clean_f32(resolve_dim_px(n.computed.padding_bottom, ref_w)),
            clean_f32(resolve_dim_px(n.computed.padding_left, ref_w)),
        ],
        margin: [
            clean_f32(resolve_dim_px(n.computed.margin_top, ref_w)),
            clean_f32(resolve_dim_px(n.computed.margin_right, ref_w)),
            clean_f32(resolve_dim_px(n.computed.margin_bottom, ref_w)),
            clean_f32(resolve_dim_px(n.computed.margin_left, ref_w)),
        ],
        hidden: n.computed.is_hidden(),
    };

    let children = n
        .children
        .iter()
        .filter(|&&c| !c.is_null() && !(*c).removed)
        .map(|&c| build_tree_dto(doc, c, Some(id), ptr_to_id, world_frames))
        .collect();

    TreeNodeDto {
        id,
        parent_id,
        tag: tag_name(n.kind),
        view_kind: view_kind_name(vk),
        classes: n.classes.clone(),
        text: n.text.as_deref().map(ToOwned::to_owned),
        image_src: n.image_src.as_deref().map(ToOwned::to_owned),
        custom_type_id: n.custom_type_id(),
        custom_payload: n
            .custom
            .as_ref()
            .and_then(|c| c.payload.as_deref())
            .map(ToOwned::to_owned),
        floats_count: n
            .custom
            .as_ref()
            .and_then(|c| c.floats.as_deref())
            .map(|f| f.len())
            .unwrap_or(0),
        handlers: decode_handlers(n.applied.handlers.unwrap_or(n.handlers)),
        frame: frame.into(),
        world_frame: world_frame.into(),
        scroll: [clean_f32(n.scroll_x), clean_f32(n.scroll_y)],
        scrollable: vk == VIEW_KIND_SCROLL || vk == VIEW_KIND_LIST,
        computed,
        inline_styles,
        children,
    }
}

// ---------------------------------------------------------------------------
// Raw C / WebAssembly ABI
// ---------------------------------------------------------------------------

#[unsafe(no_mangle)]
pub extern "C" fn wasm_alloc(size: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(size.max(1));
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn wasm_dealloc(ptr: *mut u8, size: usize) {
    if !ptr.is_null() {
        let _ = Vec::from_raw_parts(ptr, 0, size.max(1));
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn studio_create() -> *mut StudioSession {
    Box::into_raw(Box::new(StudioSession::new()))
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn studio_destroy(session: *mut StudioSession) {
    if !session.is_null() {
        drop(Box::from_raw(session));
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn studio_load_baked(
    session: *mut StudioSession,
    bytes_ptr: *const u8,
    bytes_len: usize,
    params_ptr: *const u8,
    params_len: usize,
) -> i32 {
    if session.is_null() || bytes_ptr.is_null() {
        return BakedError::NullArg as i32;
    }
    let s = &mut *session;
    let bytes = std::slice::from_raw_parts(bytes_ptr, bytes_len);
    let params = if !params_ptr.is_null() && params_len > 0 {
        std::str::from_utf8(std::slice::from_raw_parts(params_ptr, params_len)).ok()
    } else {
        None
    };
    match s.load_baked(bytes, params) {
        Ok(_) => 0,
        Err(err) => {
            s.last_error = err.as_cstr().to_bytes().to_vec();
            err as i32
        }
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn studio_set_params(
    session: *mut StudioSession,
    params_ptr: *const u8,
    params_len: usize,
) -> i32 {
    if session.is_null() {
        return BakedError::NullArg as i32;
    }
    let s = &mut *session;
    if s.raw_bytes.is_empty() {
        return BakedError::TooShort as i32;
    }
    let bytes = s.raw_bytes.clone();
    let params = if !params_ptr.is_null() && params_len > 0 {
        std::str::from_utf8(std::slice::from_raw_parts(params_ptr, params_len)).ok()
    } else {
        None
    };
    match s.load_baked(&bytes, params) {
        Ok(_) => 0,
        Err(err) => {
            s.last_error = err.as_cstr().to_bytes().to_vec();
            err as i32
        }
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn studio_commit(
    session: *mut StudioSession,
    width: f32,
    height: f32,
    dpr: f32,
    dark_mode: u32,
    rtl: u32,
    safe_top: f32,
    safe_right: f32,
    safe_bottom: f32,
    safe_left: f32,
) -> i32 {
    if session.is_null() {
        return -1;
    }
    let s = &mut *session;
    match s.commit_and_snapshot(
        width,
        height,
        dpr,
        dark_mode != 0,
        rtl != 0,
        [safe_top, safe_right, safe_bottom, safe_left],
    ) {
        Ok(()) => 0,
        Err(msg) => {
            s.last_error = msg.into_bytes();
            -2
        }
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn studio_set_scroll(
    session: *mut StudioSession,
    node_id: u32,
    sx: f32,
    sy: f32,
) -> i32 {
    if session.is_null() {
        return -1;
    }
    let s = &mut *session;
    match s.set_scroll(node_id, sx, sy) {
        Ok(()) => 0,
        Err(msg) => {
            s.last_error = msg.into_bytes();
            -2
        }
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn studio_get_snapshot_ptr(session: *const StudioSession) -> *const u8 {
    if session.is_null() {
        return std::ptr::null();
    }
    (*session).snapshot_json.as_ptr()
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn studio_get_snapshot_len(session: *const StudioSession) -> usize {
    if session.is_null() {
        return 0;
    }
    (*session).snapshot_json.len()
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn studio_get_error_ptr(session: *const StudioSession) -> *const u8 {
    if session.is_null() {
        return std::ptr::null();
    }
    (*session).last_error.as_ptr()
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn studio_get_error_len(session: *const StudioSession) -> usize {
    if session.is_null() {
        return 0;
    }
    (*session).last_error.len()
}

#[cfg(test)]
mod tests {
    use super::*;
    use bake_core::baked::encode_baked_from_doc;
    use bake_core::style_keys::StyleKey;

    #[test]
    fn loads_baked_runs_layout_and_serializes_paint_scene() {
        let mut src = Doc::new(HostCallbacks::default(), std::ptr::null_mut());
        unsafe {
            let root = src.root;
            let card = src.create_baked_node(Tag::Div);
            src.set_class_list(card, "card");
            src.set_style(card, StyleKey::Width, 300.0, UNIT_POINT);
            src.set_style(card, StyleKey::PaddingTop, 16.0, UNIT_POINT);
            src.set_style(card, StyleKey::PaddingBottom, 16.0, UNIT_POINT);
            src.set_style(card, StyleKey::PaddingLeft, 16.0, UNIT_POINT);
            src.set_style(card, StyleKey::PaddingRight, 16.0, UNIT_POINT);
            src.set_style(card, StyleKey::BackgroundColor, 0xFF1E293Bu32 as f64, UNIT_POINT);
            src.insert_node(root, card, std::ptr::null_mut());

            let txt = src.create_baked_node(Tag::Text);
            src.set_text(
                txt,
                "Hello \u{001E}bn:param:name\u{001F}World\u{001E}",
            );
            src.set_style(txt, StyleKey::Color, 0xFFFFFFFFu32 as f64, UNIT_POINT);
            src.set_style(txt, StyleKey::FontSize, 18.0, UNIT_POINT);
            src.insert_node(card, txt, std::ptr::null_mut());
        }
        let css = ".card { border-radius: 12px; } @media (prefers-color-scheme: dark) { .card { background-color: #09090b; } }";
        let bytes = encode_baked_from_doc(&src, css, 0, 0xABCD_1234, 390.0, 844.0);

        let mut session = StudioSession::new();
        let header = session
            .load_baked(&bytes, Some(r#"{"name":"Studio"}"#))
            .expect("load_baked succeeds");
        assert_eq!(header.node_count, 2);
        assert_eq!(header.ref_width, 390.0);

        session
            .commit_and_snapshot(390.0, 844.0, 2.0, false, false, [47.0, 0.0, 34.0, 0.0])
            .expect("commit succeeds");

        let val: serde_json::Value =
            serde_json::from_slice(session.snapshot_bytes()).expect("valid json");
        assert_eq!(val["header"]["nodeCount"], 2);
        assert_eq!(val["header"]["detectedParams"][0]["key"], "name");
        assert_eq!(val["header"]["detectedParams"][0]["fallback"], "World");
        assert_eq!(val["paint"].as_array().unwrap().len(), 2);
        // `div` uses CSS default `box-sizing: content-box`, so width 300 + 16*2 padding = 332
        assert_eq!(val["paint"][0]["bounds"]["w"], 332.0);
        assert_eq!(val["paint"][1]["content"]["kind"], "text");
        assert_eq!(val["paint"][1]["content"]["text"], "Hello Studio");

        // Re-commit in dark mode: CSS media query updates .card background (inline style still wins on inline bg,
        // verify darkMode flag updates cleanly).
        session
            .commit_and_snapshot(390.0, 844.0, 2.0, true, false, [0.0; 4])
            .expect("dark commit succeeds");
        let dark_val: serde_json::Value =
            serde_json::from_slice(session.snapshot_bytes()).expect("valid dark json");
        assert_eq!(dark_val["viewport"]["darkMode"], true);
    }

    #[test]
    fn rejects_invalid_baked_buffer_fail_closed() {
        let mut session = StudioSession::new();
        let err = session.load_baked(b"not a baked file", None).unwrap_err();
        assert_eq!(err, BakedError::TooShort);
    }

    #[test]
    fn upgrades_append_only_v2_kind_table_and_rejects_v3_tags_in_v2() {
        let mut src = Doc::new(HostCallbacks::default(), std::ptr::null_mut());
        unsafe {
            let card = src.create_baked_node(Tag::Div);
            src.insert_node(src.root, card, std::ptr::null_mut());
        }
        let mut v2_bytes = encode_baked_from_doc(&src, "", 0, 0, 390.0, 844.0);
        // Simulate a v2 kind-table .baked file (e.g. built before Tag::Legend = 70 was appended).
        v2_bytes[14..16].copy_from_slice(&2u16.to_le_bytes());

        // Strict bake-core still fails closed on kind table mismatch.
        let mut strict_doc = Doc::new(HostCallbacks::default(), std::ptr::null_mut());
        assert_eq!(
            load_baked_with_params(&mut strict_doc, &v2_bytes, None, None).unwrap_err(),
            BakedError::BadKindTable
        );

        // Studio upgrades append-only v2 files cleanly when all tags are < 70.
        let mut session = StudioSession::new();
        let header = session
            .load_baked(&v2_bytes, None)
            .expect("Studio loads append-only v2 .baked cleanly");
        assert_eq!(header.node_count, 1);

        // Forged v2 buffer carrying v3 tag Legend (70) must still be rejected.
        let mut src_legend = Doc::new(HostCallbacks::default(), std::ptr::null_mut());
        unsafe {
            let legend = src_legend.create_baked_node(Tag::Legend);
            src_legend.insert_node(src_legend.root, legend, std::ptr::null_mut());
        }
        let mut bad_v2 = encode_baked_from_doc(&src_legend, "", 0, 0, 390.0, 844.0);
        bad_v2[14..16].copy_from_slice(&2u16.to_le_bytes());
        assert_eq!(
            session.load_baked(&bad_v2, None).unwrap_err(),
            BakedError::BadKindTable
        );
    }

    #[test]
    fn all_committed_studio_samples_load_strictly_with_current_core() {
        let manifest_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        let samples_dir = manifest_dir.join("../../../../docs/public/studio/samples");
        for rel in [
            "norrow/frame.baked",
            "market-ticker.baked",
            "ios-swiftui-connect.baked",
        ] {
            let path = samples_dir.join(rel);
            let bytes = std::fs::read(&path)
                .unwrap_or_else(|e| panic!("missing studio sample {}: {e}", path.display()));
            let mut doc = Doc::new(HostCallbacks::default(), std::ptr::null_mut());
            let header = load_baked_with_params(&mut doc, &bytes, None, None).unwrap_or_else(|e| {
                panic!(
                    "committed studio sample {} failed strict bake-core load ({e:?}); regenerate with `node docs/scripts/build-studio-wasm.ts`",
                    path.display()
                )
            });
            assert!(header.node_count > 0, "sample {rel} has no nodes");
        }
    }
}
