//! CSS `font-synthesis` on a family with one regular face: `font-weight: 700` and `font-style:
//! italic` measure exactly like the regular face (Chromium keeps the advances, with or without
//! synthesis, for web fonts and for regular-only system families alike); with `font-synthesis:
//! auto` the glyphs are drawn heavier / slanted, with `none` they are drawn exactly as the
//! regular face.
#![cfg(windows)]

use std::path::PathBuf;
use std::sync::Arc;

use bake_text::{BlockStyle, LineHeight, PaintTarget, TextAlign, TextLayout, TextRun, TextStyle, WhiteSpace};
use bake_text_windows::DirectWriteBackend;
use windows::Win32::Graphics::Direct2D::Common::*;
use windows::Win32::Graphics::Direct2D::*;
use windows::Win32::Graphics::Dxgi::Common::DXGI_FORMAT_B8G8R8A8_UNORM;
use windows::Win32::Graphics::Imaging::*;
use windows::Win32::System::Com::*;
use windows::core::Interface;

const TEXT: &str = "BakeNative scaffold a cat";

fn corpus_font() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../bake-text/corpus/fonts/BakeCorpusSans-Regular.ttf")
}

fn style(family: &str, weight: i64, italic: bool, synthesis: bool) -> TextStyle {
    TextStyle {
        font_family: Arc::new(vec![family.into()]),
        font_size: 32.0,
        font_weight: weight,
        italic,
        font_synthesis_weight: synthesis,
        font_synthesis_style: synthesis,
        ..Default::default()
    }
}

/// The line width and the drawn pixels (BGRA) of `TEXT` in `style`.
fn render(backend: &Arc<DirectWriteBackend>, style: TextStyle) -> (f64, Vec<u8>) {
    let block = BlockStyle { text: style.clone(), line_height: LineHeight::Px(44.0), white_space: WhiteSpace::Pre, text_align: TextAlign::Start, ..Default::default() };
    let layout = TextLayout::new(backend.clone(), vec![TextRun::new(TEXT, style)], block);
    let (w, h) = layout.measure(None);
    let (pw, ph) = (w.ceil() as u32 + 24, h.ceil() as u32 + 8);
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let wic: IWICImagingFactory = CoCreateInstance(&CLSID_WICImagingFactory, None, CLSCTX_INPROC_SERVER).unwrap();
        let bitmap = wic.CreateBitmap(pw, ph, &GUID_WICPixelFormat32bppPBGRA, WICBitmapCacheOnLoad).unwrap();
        let d2d: ID2D1Factory = D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None).unwrap();
        let props = D2D1_RENDER_TARGET_PROPERTIES {
            pixelFormat: D2D1_PIXEL_FORMAT { format: DXGI_FORMAT_B8G8R8A8_UNORM, alphaMode: D2D1_ALPHA_MODE_PREMULTIPLIED },
            dpiX: 96.0,
            dpiY: 96.0,
            r#type: D2D1_RENDER_TARGET_TYPE_DEFAULT,
            usage: D2D1_RENDER_TARGET_USAGE_NONE,
            minLevel: D2D1_FEATURE_LEVEL_DEFAULT,
        };
        let rt = d2d.CreateWicBitmapRenderTarget(&bitmap, &props).unwrap();
        rt.BeginDraw();
        rt.Clear(Some(&D2D1_COLOR_F { r: 1.0, g: 1.0, b: 1.0, a: 1.0 }));
        layout.draw((4.0, 4.0, w, h), PaintTarget(rt.as_raw()));
        rt.EndDraw(None, None).unwrap();
        let mut px = vec![0u8; (pw * ph * 4) as usize];
        bitmap.CopyPixels(std::ptr::null(), pw * 4, &mut px).unwrap();
        (w, px)
    }
}

fn ink(px: &[u8]) -> u64 {
    px.chunks(4).map(|p| 255 - p[0] as u64).sum()
}

fn check(backend: &Arc<DirectWriteBackend>, family: &str) {
    let (regular_w, regular) = render(backend, style(family, 400, false, true));
    assert_eq!(backend.resolved_family(&style(family, 700, false, true)), family);
    for synthesis in [true, false] {
        for weight in [600, 700, 900] {
            let (w, px) = render(backend, style(family, weight, false, synthesis));
            assert_eq!(w, regular_w, "{family} {weight} (synthesis {synthesis}): advances must not change");
            if synthesis {
                let (a, b) = (ink(&px) as f64, ink(&regular) as f64);
                assert!(a > b * 1.1, "{family} {weight}: synthetic bold ink {a} vs regular {b}");
            } else {
                assert!(px == regular, "{family} {weight} with font-synthesis: none must draw the regular face");
            }
        }
        // Below Chromium's bold threshold: the regular face, no synthesis.
        let (w, px) = render(backend, style(family, 500, false, synthesis));
        assert_eq!(w, regular_w);
        assert!(px == regular, "{family} 500 must draw the regular face");
        let (w, px) = render(backend, style(family, 400, true, synthesis));
        assert_eq!(w, regular_w, "{family} italic (synthesis {synthesis}): advances must not change");
        assert_eq!(px == regular, !synthesis, "{family} italic: slanted only with font-synthesis-style: auto");
    }
}

#[test]
fn web_font_with_one_regular_face() {
    let backend = Arc::new(DirectWriteBackend::with_font_files(&[corpus_font()]).unwrap());
    check(&backend, "Bake Corpus Sans");
}

/// Gabriola ships with Windows and has only a regular face. Chromium on Windows 11 measures
/// `TEXT` at 32 px the same at 400 and 700 (and draws 700 heavier).
#[test]
fn system_family_with_one_regular_face() {
    let backend = Arc::new(DirectWriteBackend::new().unwrap());
    if backend.resolved_family(&style("Gabriola", 400, false, true)) != "Gabriola" {
        eprintln!("Gabriola is not installed: skipped");
        return;
    }
    check(&backend, "Gabriola");
}
