//! Direct2D drawing through `TextLayout::draw`: renders corpus paragraphs into a WIC bitmap,
//! checks that ink lands inside each laid-out line box, and writes the image to
//! `<target dir>/tmp/bake-text-windows-draw.png` (`CARGO_TARGET_TMPDIR`, which follows
//! `CARGO_TARGET_DIR`) for inspection.
#![cfg(windows)]

use std::path::PathBuf;
use std::sync::Arc;

use bake_css::Rgba;
use bake_text::{BlockStyle, LineHeight, PaintTarget, TextAlign, TextLayout, TextRun, TextStyle, WhiteSpace};
use bake_text_windows::DirectWriteBackend;
use windows::Win32::Foundation::GENERIC_WRITE;
use windows::Win32::Graphics::Direct2D::Common::*;
use windows::Win32::Graphics::Direct2D::*;
use windows::Win32::Graphics::Dxgi::Common::DXGI_FORMAT_B8G8R8A8_UNORM;
use windows::Win32::Graphics::Imaging::*;
use windows::Win32::System::Com::*;
use windows::core::{Interface, PCWSTR};

const W: u32 = 420;

fn corpus_font() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../bake-text/corpus/fonts/BakeCorpusSans-Regular.ttf")
}

fn style(size: f64) -> TextStyle {
    TextStyle { font_family: Arc::new(vec!["Bake Corpus Sans".into()]), font_size: size, ..Default::default() }
}

fn block(size: f64, align: TextAlign, white_space: WhiteSpace) -> BlockStyle {
    BlockStyle { text: style(size), line_height: LineHeight::Px((size * 1.45).round()), white_space, text_align: align, ..Default::default() }
}

#[test]
fn draws_lines_into_a_wic_bitmap() {
    let backend = Arc::new(DirectWriteBackend::with_font_files(&[corpus_font()]).unwrap());
    let red = Rgba { r: 0.8, g: 0.1, b: 0.1, a: 1.0 };
    let paragraphs = vec![
        TextLayout::new(
            backend.clone(),
            vec![TextRun::new("Scaffold an app, mount a component, and the .tsrx essentials: x ( y ) z, \"quoted\", state-of-the-art.", style(16.0))],
            block(16.0, TextAlign::Start, WhiteSpace::Normal),
        ),
        TextLayout::new(
            backend.clone(),
            vec![TextRun::new("옥타푸스는 웹 표준 CSS로 네이티브 화면을 그리는 프레임워크입니다. 全角　スペース 中文混排。", style(16.0))],
            block(16.0, TextAlign::Center, WhiteSpace::Normal),
        ),
        TextLayout::new(
            backend.clone(),
            vec![TextRun::new("مرحبا بالعالم 👋🏽 🇰🇷 emoji", style(20.0))],
            block(20.0, TextAlign::Right, WhiteSpace::Normal),
        ),
        TextLayout::new(
            backend.clone(),
            vec![
                TextRun::new("Bold intro ", style(16.0)),
                TextRun::new("larger middle ", style(20.0)),
                TextRun::new("red ", TextStyle { color: red, line_through: true, ..style(13.0) }),
                TextRun::new("spaced", TextStyle { letter_spacing: 3.0, underline: true, ..style(16.0) }),
            ],
            block(16.0, TextAlign::Start, WhiteSpace::Normal),
        ),
        TextLayout::new(
            backend.clone(),
            vec![TextRun::new("a\tb\tc\nlonger\tcell\tend", style(14.0))],
            block(14.0, TextAlign::Start, WhiteSpace::Pre),
        ),
    ];
    let width = 300.0;
    let margin = 16.0;
    let mut y = margin;
    let mut boxes = Vec::new();
    for p in &paragraphs {
        let lines = p.line_boxes(width);
        let h = p.measure(Some(width)).1;
        for l in &lines {
            boxes.push((margin + l.x, y + l.top, l.width, p.line_height()));
        }
        y += h + margin;
    }
    let height = y.ceil() as u32;

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let wic: IWICImagingFactory = CoCreateInstance(&CLSID_WICImagingFactory, None, CLSCTX_INPROC_SERVER).unwrap();
        let bitmap = wic.CreateBitmap(W, height, &GUID_WICPixelFormat32bppPBGRA, WICBitmapCacheOnLoad).unwrap();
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
        rt.BeginDraw();
        rt.Clear(Some(&D2D1_COLOR_F { r: 1.0, g: 1.0, b: 1.0, a: 1.0 }));
        let mut y = margin;
        for p in &paragraphs {
            let h = p.measure(Some(width)).1;
            p.draw((margin, y, width, h), PaintTarget(rt.as_raw()));
            y += h + margin;
        }
        rt.EndDraw(None, None).unwrap();

        let stride = W * 4;
        let mut pixels = vec![0u8; (stride * height) as usize];
        bitmap.CopyPixels(std::ptr::null(), stride, &mut pixels).unwrap();
        let ink = |x: u32, y: u32| {
            let i = (y * stride + x * 4) as usize;
            pixels[i] < 160 || pixels[i + 1] < 160 || pixels[i + 2] < 160
        };
        // Every line box has ink; no ink outside the content box (glyph overhang aside).
        for &(x, top, w, h) in &boxes {
            let (x0, x1) = (x.floor() as u32, ((x + w).ceil() as u32).min(W - 1));
            let (y0, y1) = (top as u32, ((top + h) as u32).min(height - 1));
            let count = (y0..y1).flat_map(|y| (x0..=x1).map(move |x| (x, y))).filter(|&(x, y)| ink(x, y)).count();
            assert!(count > 20, "line box {x},{top} {w}x{h} has {count} ink pixels");
        }
        let outside = (0..height)
            .flat_map(|y| (0..W).map(move |x| (x, y)))
            .filter(|&(x, _)| (x as f64) < margin - 3.0 || (x as f64) > margin + width + 3.0)
            .filter(|&(x, y)| ink(x, y))
            .count();
        assert_eq!(outside, 0, "ink outside the content box");

        // Cargo's scratch dir for integration tests: under whatever target dir the build uses.
        let dir = PathBuf::from(env!("CARGO_TARGET_TMPDIR"));
        std::fs::create_dir_all(&dir).unwrap();
        let out = dir.join("bake-text-windows-draw.png");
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
        println!("wrote {}", out.display());
    }
}

/// Renders `text` (system fonts, black) into a WIC bitmap; returns the pixels (BGRA), width
/// and height.
fn render(backend: &Arc<DirectWriteBackend>, text: &str, size: f64) -> (Vec<u8>, u32, u32, f64) {
    let style = TextStyle { font_family: Arc::new(vec!["Segoe UI".into()]), font_size: size, ..Default::default() };
    let block = BlockStyle { text: style.clone(), line_height: LineHeight::Px((size * 1.4).round()), white_space: WhiteSpace::Pre, text_align: TextAlign::Start, ..Default::default() };
    let layout = TextLayout::new(backend.clone(), vec![TextRun::new(text, style)], block);
    let (w, h) = layout.measure(None);
    let (pw, ph) = (w.ceil() as u32 + 8, h.ceil() as u32 + 8);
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
        (px, pw, ph, w)
    }
}

/// Pixels whose channels differ by more than 60 (color, not gray anti-aliasing).
fn colored(px: &[u8]) -> usize {
    px.chunks(4).filter(|p| p[..3].iter().max().unwrap() - p[..3].iter().min().unwrap() > 60).count()
}

#[test]
fn color_emoji_draw_in_color_with_the_same_advances() {
    let backend = Arc::new(DirectWriteBackend::new().unwrap());
    let (emoji, ..) = render(&backend, "😀🍎🇰🇷👋🏽", 32.0);
    let (plain, ..) = render(&backend, "BakeNative abc", 32.0);
    let n = colored(&emoji);
    assert!(n > 400, "color emoji drew {n} colored pixels (monochrome outlines?)");
    assert_eq!(colored(&plain), 0, "plain text must stay gray-scale");
    // Drawing does not change measurement: the line is as wide as the advances sum.
    let style = TextStyle { font_family: Arc::new(vec!["Segoe UI".into()]), font_size: 32.0, ..Default::default() };
    let width = bake_text::single_line_width(backend.as_ref(), "😀🍎🇰🇷👋🏽", &style);
    let (.., measured) = render(&backend, "😀🍎🇰🇷👋🏽", 32.0);
    assert!((width - measured).abs() < 1e-6, "{width} vs {measured}");
}
