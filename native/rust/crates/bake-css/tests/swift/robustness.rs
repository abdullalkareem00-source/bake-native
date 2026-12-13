//! Port of `RobustnessTests.swift` (1 test).

use crate::support::*;
use bake_css::*;

/// Deterministic mutations of real CSS must never crash the parser or resolver.
#[test]
fn mutated_css_never_crashes() {
    for css in mutation_corpus() {
        let r = Rendered::new(&[&css], env(ColorScheme::Dark), reference_app());
        let _ = r.resolver.canvas_background();
    }
    // Pathological values.
    let values = [
        "calc(", "calc(1px +)", "var(", "var(--a", "rgb(", "#", "repeat(", "minmax(1px)", "1e999px", "-", "--", "/",
        "calc(1px / 0)", "repeat(auto-fit,)", "hsl(nan, 1%, 1%)", "clamp(1px)", "var(--x,,)", "\u{0}",
    ];
    let props = [
        "width", "color", "grid-template-columns", "font", "border", "flex", "margin", "font-size", "line-height",
        "border-radius", "background",
    ];
    for v in values {
        for p in props {
            let _ = style(&format!(".t {{ {p}: {v} }}"), n("div").cls("t").style(vec![(p, s(v))]));
        }
    }
}
