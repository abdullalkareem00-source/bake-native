//! Rasterizes SVG markup with `bake_svg::rasterize` for the parity harness
//! (tests/svg-parity/run.ts): `svg_raster <jobs.json>`, where the file is
//! `[{"file": "a.svg", "w": 24, "h": 24, "scale": 2, "color": [r, g, b, a], "out": "a.rgba"}]`
//! (color 0...1), optionally `"origin": [x, y]`, the device pixel the bitmap's top-left lands on
//! (`bake_svg::rasterize_at`; Chromium's edges depend on it). Writes `w * scale` x `h * scale` premultiplied RGBA8 to `out` (empty when the
//! markup does not parse). On Windows `<text>` shapes with DirectWrite (the system fonts, as
//! Chromium on Windows); elsewhere text draws nothing.

use bake_svg::{Size, SvgElement, SvgRgba, Transform, rasterize_at};

fn main() {
    let path = std::env::args().nth(1).expect("usage: svg_raster <jobs.json>");
    #[cfg(windows)]
    bake_text::TextSystem::install(std::sync::Arc::new(bake_text_windows::DirectWriteBackend::new().expect("DirectWrite")));
    let jobs: serde_json::Value = serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
    let mut failed = 0;
    for job in jobs.as_array().unwrap() {
        let file = job["file"].as_str().unwrap();
        let out = job["out"].as_str().unwrap();
        let (w, h, scale) = (job["w"].as_f64().unwrap(), job["h"].as_f64().unwrap(), job["scale"].as_f64().unwrap());
        let c: Vec<f64> = job["color"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
        let origin = job["origin"].as_array().map_or((0, 0), |o| (o[0].as_i64().unwrap() as i32, o[1].as_i64().unwrap() as i32));
        let markup = std::fs::read_to_string(file).unwrap();
        let (pw, ph) = ((w * scale).ceil() as u32, (h * scale).ceil() as u32);
        let data = SvgElement::parse(&markup)
            .and_then(|el| rasterize_at(&el, Size::new(w, h), pw, ph, Transform::scale(scale, scale), SvgRgba::new(c[0], c[1], c[2], c[3]), origin))
            .map(|r| r.data)
            .unwrap_or_else(|| {
                failed += 1;
                eprintln!("did not parse: {file}");
                Vec::new()
            });
        std::fs::write(out, data).unwrap();
    }
    std::process::exit(if failed > 0 { 1 } else { 0 });
}
