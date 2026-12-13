//! Glyph ink probe (Windows glyph ink follow-up): draws sample lines in "Bake Parity Sans" through
//! `TextLayout::draw` (the host's path) with given Direct2D text rendering parameters, one line per
//! foreground / background pair, into a PNG. `tests/e2e/parity5/ink-probe.ts` draws the same
//! lines in Chromium and compares the glyph ink per line.
//!
//! cargo run --release -p bake-text-windows --example ink_probe -- <out.png> <rows.json> [gamma contrast grayContrast | default]
// Windows only (DirectWrite); elsewhere the example builds to an empty program.
fn main() {
    #[cfg(windows)]
    imp::main();
}

#[cfg(windows)]
mod imp {

use std::path::PathBuf;
use std::sync::Arc;

use bake_css::Rgba;
use bake_text::{BlockStyle, LineHeight, PaintTarget, TextAlign, TextLayout, TextRun, TextStyle, WhiteSpace};
use bake_text_windows::DirectWriteBackend;
use windows::Win32::Foundation::GENERIC_WRITE;
use windows::Win32::Graphics::Direct2D::Common::*;
use windows::Win32::Graphics::Direct2D::*;
use windows::Win32::Graphics::DirectWrite::*;
use windows::Win32::Graphics::Dxgi::Common::DXGI_FORMAT_B8G8R8A8_UNORM;
use windows::Win32::Graphics::Imaging::*;
use windows::Win32::System::Com::*;
use windows::core::{Interface, PCWSTR};

#[derive(serde::Deserialize)]
struct Probe {
    width: u32,
    row_height: f64,
    text: String,
    size: f64,
    /// CSS `letter-spacing` in px (0: none).
    #[serde(default)]
    letter_spacing: f64,
    rows: Vec<(String, String)>,
}

fn hex(s: &str) -> Rgba {
    let v = |i: usize| u8::from_str_radix(&s[i..i + 2], 16).unwrap() as f64 / 255.0;
    Rgba { r: v(1), g: v(3), b: v(5), a: if s.len() > 7 { v(7) } else { 1.0 } }
}

pub fn main() {
    let args: Vec<String> = std::env::args().collect();
    let out = PathBuf::from(&args[1]);
    let probe: Probe = serde_json::from_str(&std::fs::read_to_string(&args[2]).unwrap()).unwrap();
    let params: Option<(f32, f32, f32)> =
        (args.len() >= 6).then(|| (args[3].parse().unwrap(), args[4].parse().unwrap(), args[5].parse().unwrap()));
    let font = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../../tests/e2e/parity5/fonts/BakeParitySans-Regular.ttf");
    let backend = Arc::new(DirectWriteBackend::with_font_files(&[font]).unwrap());
    let height = (probe.rows.len() as f64 * probe.row_height).ceil() as u32;
    let (w, h) = (probe.width, height);
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let wic: IWICImagingFactory = CoCreateInstance(&CLSID_WICImagingFactory, None, CLSCTX_INPROC_SERVER).unwrap();
        let bitmap = wic.CreateBitmap(w, h, &GUID_WICPixelFormat32bppPBGRA, WICBitmapCacheOnLoad).unwrap();
        let d2d: ID2D1Factory = D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None).unwrap();
        let props = D2D1_RENDER_TARGET_PROPERTIES {
            r#type: D2D1_RENDER_TARGET_TYPE_DEFAULT,
            pixelFormat: D2D1_PIXEL_FORMAT { format: DXGI_FORMAT_B8G8R8A8_UNORM, alphaMode: D2D1_ALPHA_MODE_PREMULTIPLIED },
            dpiX: 96.0,
            dpiY: 96.0,
            usage: D2D1_RENDER_TARGET_USAGE_NONE,
            minLevel: D2D1_FEATURE_LEVEL_DEFAULT,
        };
        let rt = d2d.CreateWicBitmapRenderTarget(&bitmap, &props).unwrap();
        rt.SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE);
        if let Some((gamma, contrast, gray)) = params {
            let dw: IDWriteFactory1 = DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED).unwrap();
            let p = dw
                .CreateCustomRenderingParams(gamma, contrast, gray, 0.0, DWRITE_PIXEL_GEOMETRY_FLAT, DWRITE_RENDERING_MODE_NATURAL_SYMMETRIC)
                .unwrap();
            rt.SetTextRenderingParams(&p.cast::<IDWriteRenderingParams>().unwrap());
        } else {
            let dw: IDWriteFactory = DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED).unwrap();
            let p: IDWriteRenderingParams1 = dw.CreateRenderingParams().unwrap().cast().unwrap();
            eprintln!(
                "default params: gamma {} contrast {} gray contrast {} cleartype {} mode {:?}",
                p.GetGamma(),
                p.GetEnhancedContrast(),
                p.GetGrayscaleEnhancedContrast(),
                p.GetClearTypeLevel(),
                p.GetRenderingMode()
            );
        }
        rt.BeginDraw();
        for (k, (fg, bg)) in probe.rows.iter().enumerate() {
            let y = k as f64 * probe.row_height;
            let b = hex(bg);
            let brush = rt.CreateSolidColorBrush(&D2D1_COLOR_F { r: b.r as f32, g: b.g as f32, b: b.b as f32, a: 1.0 }, None).unwrap();
            rt.FillRectangle(&D2D_RECT_F { left: 0.0, top: y as f32, right: w as f32, bottom: (y + probe.row_height) as f32 }, &brush);
            let style = TextStyle { font_family: Arc::new(vec!["Bake Parity Sans".into()]), font_size: probe.size, letter_spacing: probe.letter_spacing, color: hex(fg), ..Default::default() };
            let block = BlockStyle { text: style.clone(), line_height: LineHeight::Px(probe.row_height), white_space: WhiteSpace::Pre, text_align: TextAlign::Start, ..Default::default() };
            let l = TextLayout::new(backend.clone(), vec![TextRun::new(probe.text.clone(), style)], block);
            l.draw((8.0, y, w as f64 - 16.0, probe.row_height), PaintTarget(rt.as_raw()));
        }
        rt.EndDraw(None, None).unwrap();
        let path: Vec<u16> = out.to_string_lossy().encode_utf16().chain([0]).collect();
        let stream = wic.CreateStream().unwrap();
        stream.InitializeFromFilename(PCWSTR(path.as_ptr()), GENERIC_WRITE.0).unwrap();
        let encoder = wic.CreateEncoder(&GUID_ContainerFormatPng, std::ptr::null()).unwrap();
        encoder.Initialize(&stream, WICBitmapEncoderNoCache).unwrap();
        let mut frame = None;
        encoder.CreateNewFrame(&mut frame, std::ptr::null_mut()).unwrap();
        let frame = frame.unwrap();
        frame.Initialize(None).unwrap();
        frame.WriteSource(&bitmap, std::ptr::null()).unwrap();
        frame.Commit().unwrap();
        encoder.Commit().unwrap();
    }
}

}
