# bake-svg

Inline SVG for every native target: parsing (markup, or the core's `{t, a, c}` element tree),
the SVG cascade, and drawing. One renderer, one rasterizer, the same pixels on every platform.

## What is drawn

- Shapes: `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`; `g`, `a`,
  `switch`; nested `svg` viewports (viewBox, preserveAspectRatio, overflow).
- `defs`, `use` (`href` / `xlink:href`, x / y, cycles draw nothing), `symbol` (its own viewBox
  in the `use` box).
- Paint: colors, `currentColor`, `none`, `url(#id) fallback` to `linearGradient` /
  `radialGradient` (objectBoundingBox / userSpaceOnUse, gradientTransform, spreadMethod,
  `href` inheritance of attributes and stops, focal point fx / fy), fill / stroke opacity.
- Strokes: width, caps, joins, miter limit, dashes.
- `clipPath` (clipPathUnits, clip-rule, shapes, text and `use` children; one shape clips by its
  path, several by an alpha mask), `mask` (maskUnits, maskContentUnits, x / y / width / height,
  `mask-type` luminance / alpha), group `opacity`.
- `text` / `tspan`: white space collapsed as CSS does, `x` / `y` / `dx` / `dy` lists per
  character, text chunks aligned by `text-anchor`, `dominant-baseline`, font family / size /
  weight / style; shaping, metrics and glyphs from the installed `bake_text` backend.
- CSS: `<style>` sheets in markup and the app's rules (type, class, id, attribute and `*`
  selectors, descendant and child combinators, specificity, `!important`), `style` attributes,
  presentation attributes (camelCase JSX names too), custom properties and `var()` with
  fallbacks (also in presentation attributes, as Chrome).

The core (`bake_document::document::svg_element`) hands each SVG element the app CSS rules that
match it (a component's `<style>` compiles into scoped app CSS) in front of its own `style`,
and the outermost `<svg>` the custom properties its `var()`s name and, with `<text>`, the font
it inherits from the HTML around it.

What is not drawn is a build error (`packages/core/native-support.json`):
`filter`, `pattern`, `marker`, `textPath`, `foreignObject`, `image` (waits for the `<img>` asset
pipeline), the attributes `filter`, `marker-*`, `fr`, `textLength`, `lengthAdjust`,
`rotate`, `paint-order`, `vector-effect`, `shape-rendering`, closed value sets (fill-rule,
units, text-anchor, ...), and CSS on SVG elements that the renderer does not draw
(`svg.unsupportedCss`: `transform`, `filter`, `mix-blend-mode`, ...; inline styles at build
time, app rules on the first commit through bake-css-lint).

## Pixels: the shared rasterizer

`rasterize` (feature `raster`) draws into premultiplied RGBA. Paints, compositing, layers,
masks and gradients are tiny-skia; which pixels a shape covers is a port of the Skia code that
decides it in Chromium (`src/skia`, f32 with Skia's order of operations, fixed point where Skia
uses it, Chromium's build flags: `SK_SUPPORT_LEGACY_CONIC_CHOP`, no `SK_RASTERIZE_EVEN_ROUNDING`):

- `skia/blink.rs`: Blink's geometry. Path data parsed as `SVGPathStringSource` parses it
  (float accumulation of digits, relative points added in float, smooth control points
  reflected in float), arcs through `SkPathBuilder::arcTo` (conics), `<rect>` as
  `addRRect` (start 0) or `addRect`, `<circle>` / `<ellipse>` as `drawOval` (`SkPath::Oval`).
- `skia/stroke.rs`: `SkStroke` / `SkPathStroker` / `SkStrokerPriv` (caps, joins, conics
  stroked as conics, cusps, `strokeRect`) at the device scale's resolution.
- `skia/aaa.rs`: analytic AA (`SkScan_AAAPath`: the convex and general edge walkers, the mask
  blitter for paths up to 32 px wide and the run-based ones, `blitFatAntiRect`),
  `SkAnalyticEdge` (quadratic / cubic forward differencing), `SkEdgeBuilder`, and
  `SkEdgeClipper` / `SkLineClipper` when a path's control points leave the clip (curves are
  then also chopped at their x extrema). Convexity is computed as `SkPathPriv::ComputeConvexity`
  does, on device-space points.
- `<text>` in solid colors under an axis-aligned scale uses the backend's glyph masks
  (`TextBackend::glyph_mask`: on Windows DirectWrite's analysis through Skia's gamma table, as
  Chromium draws text); otherwise the glyph outlines are filled.

Skia works in device space, so the same shape can cover pixels differently at another whole
pixel position (float rounding of the device coordinates; e.g. a round-capped diagonal's
outline counts as convex at device (0, 0) and not at (8, 8), which picks a different scan
converter). `rasterize_at` takes the bitmap's device position; hosts that blit pixel for pixel
pass it (Windows does). Clip paths and dashed or hairline strokes still use tiny-skia's stroker
and the approximate coverage in `coverage.rs`.

The box an SVG view is drawn in is pixel-snapped (bake-document `snap_specs`), but Chromium lays the
SVG root out in its unsnapped box (LayoutUnits): the viewBox / preserveAspectRatio transform and
percentages use that size, the content is drawn unscaled at the snapped origin and clipped to the
snapped box. `snap_specs` sets the root's `data-bake-layout-size` (`LAYOUT_SIZE_ATTRIBUTE`, CSS px)
when the two differ, and `draw` lays out in it. A `width: 100%; height: auto` chart of 308 x
600:180 is 92.390625 high and drawn 92 high: laid out in 308 x 92 its meet scale came from the
height and every bar moved 0.65 px (60 / 255 on its edges, the examples/app stats and starter
cells on Windows); laid out in 308 x 92.390625 it is within 2 / 255 of Chromium.

## Hosts

- Desktop (`bake-host-gpui`): rasterizes inline SVG with `bake-svg` at the device scale and blits the bitmap.
- Android (`bake-host-android`): rasterizes inline SVG directly in `host_jni.rs` and blits the bitmap into Android views.
- iOS (`native/uikit/Sources`, `bake_svg.h`): calls `bake_svg_parse_document`, `bake_svg_rasterize`, and `bake_svg_free`.

## Chrome parity

`tests/svg-parity/run.ts` renders every Lucide and Heroicons icon and the chart fixtures
(`tests/svg-parity/fixtures`) in Chromium and with `rasterize_at` at the device position (within
Chromium's 256 px raster tile) each icon is drawn at, at 1x and 2x, and compares them
(`pnpm --filter @bake-native/svg-parity-tests test`, with the Rust toolchain on PATH).

Measured on Windows 11 with Chromium 159 (headless shell), 2026-11-27, tolerances as in
tests/parity (a pixel differs when a channel is off by more than 12 and no neighbour within
1 device px matches it, nor the 3x3 average); strict pass: at most 0.1% (or 1 px) of an image:

| set | images | strict pass @1x / @2x | identical (every channel within 12) @1x / @2x |
| --- | ---: | ---: | ---: |
| Lucide | 2416 | 2416 / 2416 | 2414 / 2388 |
| Heroicons 24 outline | 324 | 324 / 324 | 321 / 324 |
| Heroicons 24 solid | 324 | 324 / 324 | 324 / 318 |
| Heroicons 20 solid | 324 | 324 / 324 | 324 / 323 |
| Heroicons 16 solid | 316 | 316 / 316 | 315 / 316 |
| chart and feature fixtures | 3 | 3 / 3 | 0 / 0 |

The grid leaves out cells that start 200 device px into a 2x tile: there Chromium draws the
same icon differently from every other position (Chromium against itself, up to 24 levels on a
round cap), which no device origin reproduces (run.ts).
