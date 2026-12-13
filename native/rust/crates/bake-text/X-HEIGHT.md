# x-height contract (`TextBackend::x_height`)

CSS `vertical-align: middle` aligns the midpoint of a box with the parent's baseline plus half
the parent's x-height. The shared inline layout (`src/inline.rs`) does the arithmetic as Blink
LayoutNG does: the shift is `(ascent - descent) / 2` of the box, in layout units, minus
`round_to_1/64(x_height / 2)` of the parent. The only platform input is the x-height, which
comes from `TextBackend::x_height(style)`.

## What a backend returns

The value is the x-height in px, unrounded, of the primary font `style` resolves to (family
fallback, weight, italic, size). It must equal Blink's `FontMetrics::XHeight()` on that platform.
Blink sets that value in `SimpleFontData::PlatformInit` (`third_party/blink/renderer/platform/fonts/simple_font_data.cc`)
from Skia's `SkFontMetrics::fXHeight`:

1. When `fXHeight` is non-zero, Blink uses it. On Apple platforms only, Blink then replaces it
   with the ink top of the `x` glyph: `-bounds.top` of glyph `x` from `SkFont::getBounds`.
   The reason is that `CTFontGetXHeight` includes the part below the baseline.
2. When `fXHeight` is 0, Blink uses `ascent * 0.56`, where `ascent` is the rounded ascent in
   `FontMetrics`. Blink also marks the font as having no x-height. That changes CSS `ex`
   (it falls back to 0.5em), but it does not change `vertical-align: middle`.

Skia's `fXHeight` depends on the scaler:

| Platform | Skia scaler | `fXHeight` |
| --- | --- | --- |
| Windows | DirectWrite (`SkScalerContext_DW`) | `DWRITE_FONT_METRICS::xHeight` from `IDWriteFontFace::GetMetrics`, scaled by `size / designUnitsPerEm` |
| Android, Linux | FreeType (`SkScalerContext_FreeType`) | OS/2 `sxHeight` (table version 2 or later), scaled. When it is missing or 0, the `yMax` of the `x` glyph's outline control box at the size |
| macOS, iOS | CoreText (`SkScalerContext_Mac`) | OS/2 `sxHeight` (version 2 or later, non-zero), scaled; otherwise `CTFontGetXHeight`. Blink then replaces it with the `x` glyph's ink top, as in step 1 |

A backend that cannot produce this value returns `None`, which is the trait default. Inline
layout then uses half the font size. Every platform backend reports it, so `bake-css-lint` has no
`vertical-align: middle` rule any more; a new backend must pass its platform's x-height cases
before it ships.

## Status

| Backend | Targets | `x_height` | Checked by |
| --- | --- | --- | --- |
| DirectWrite (`bake-text-windows`) | Windows | `xHeight * size / upem`, or `ascent * 0.56` when the font reports 0 | `bake-host-windows/tests/xheight_chromium.rs` (`xheight/chromium.json`) |
| CoreText (`bake-text` `CallbackBackend`, Swift callbacks) | macOS, iOS | The Apple rule below | macOS: `native/rust/apple/e2e.sh` (`xheight/apple/chromium.json`). iOS: no Chromium, see below |
| Minikin (`bake-text-android`) | Android | The FreeType rule below | `native/android/bakenative/text-corpus.sh xheight` (`xheight/android/chromium.json`) |
| `FixedBackend` (tests) | none | `0.5 * font_size` | |
| parley (`bake-text-parley`, evaluation only) | none | `None` | |

Each recording lists installed fonts at 11, 13.5, 16, 24 and 37 px. Every case lays out, through
the core, zero-height and 17 px inline-blocks and a text span with `vertical-align: middle` in
parents of each size. The runners compare every box and text fragment within 1/64 px and every
x-height within 1/64 px of Chromium's `1ex`. The recordings use the installed fonts of the
machine that made them; a system font update (the macOS system font in particular) needs a new
recording. The macOS and Android runners are not in CI: they need the platform's fonts and, for Android,
a device.

| Platform | Reference | Fonts | Cases | x-heights (max delta) |
| --- | --- | --- | --- | --- |
| Windows | Chromium 159 | 13 | 13 / 13 | 65 / 65 (0.00014 px) |
| macOS 27.0.1 | Chromium 159 (Playwright) | 18 | 18 / 18 (max delta 0 vertical, 1/64 px horizontal) | 90 / 90 (0.00015 px) |
| Android (emulator, API 35) | Chrome 124 on the device, over CDP | 8 `fonts.xml` families | 8 / 8 (max delta 0) | 40 / 40 (0.00014 px) |

Windows: Cambria is left out. At 13.5 and 16 px, the sizes where it has embedded bitmaps,
Chromium measures it with GDI-compatible metrics. Those metrics are hinted and whole-pixel: the
x-height is 7 px instead of 7.47 px at 16 px, and every advance differs. The DirectWrite
backend does not use that measuring mode yet. This gap is in the backend as a whole, not only
in its x-height.

iOS has no Chromium, and no committed runner. The macOS recording, run once on the iOS simulator
(iOS 27.2, `Platform::Ios`, through `bake_e2e_chromium_suite` built for `aarch64-apple-ios-sim`),
gave the same x-heights for every family iOS also installs: 80 / 90 within 1/64 px, and 13 / 18
cases. The 10 x-heights that differ are Times and Apple Chancery. The cases that differ do so for reasons other
than x-height: Times and Apple Chancery are not installed on iOS (the resolver falls back to
Times New Roman), Blink's ascent hack for Times, Helvetica and Courier is macOS-only, and the
iOS system font has other ascent and descent values than the macOS one.

## Apple (CoreText): what the Swift callbacks do

`BakeTextCoreText.xHeight` (`native/rust/apple/Sources/BakeTextCoreText/BakeTextCoreText.swift`)
fills `BakeTextFontMetrics.x_height`, cached per font:

1. Skia's `fXHeight`: OS/2 `sxHeight * size / unitsPerEm` when the table is version 2 or later
   and the value is non-zero. Otherwise `CTFontGetXHeight`. When it is 0, the callback reports a
   negative value, and Rust uses `ascent * 0.56` with the rounded ascent.
2. When the font maps `x`, Blink replaces it with the top of the glyph. On Apple, Chromium's
   glyph bounds are the bounds of the glyph path (`SkPath::getBounds`, control points included).
   They are not rounded or outset. The callback uses `CGPath.boundingBox` of
   `CTFontCreatePathForGlyph`, or `CTFontGetBoundingRectsForGlyphs` for a glyph without a path.

Measured with Chromium 159 on macOS:

- The value is not whole-pixel. For example, Helvetica at 16 px is 8.3672 px.
- The path bounds matter. For the system font at 19 to 24 px, `CTFontGetBoundingRectsForGlyphs`
  is up to 0.0097 px off, while the path bounds match.
- The glyph top replaces the table value. For Apple SD Gothic Neo at 16 px, Chromium gives
  8.608 px, which is the glyph top. `sxHeight` and `CTFontGetXHeight` are both 8.032 px.
- The OS/2 value applies when there is no `x`. Apple Color Emoji gives 10 px, which is
  `sxHeight` 500 / 800 em. `CTFontGetXHeight` would give 12.5 px.

The macOS metrics (not iOS: the hack is `BUILDFLAG(IS_MAC)` in Blink) also apply Blink's ascent hack (`FontMetrics::AscentDescentWithHacks`).
Times, Helvetica and Courier get `floor((ascent + descent) * 0.15 + 0.5)` more ascent, computed
in float. Without it, those families sat 2 px (16 px) to 6 px (37 px) high.

## Android (Minikin): what `BakeText.metrics` does

`BakeText.xHeight` (`native/android/bakenative/src/main/kotlin/com/bakenative/text/BakeText.kt`) reports
Skia FreeType's `fXHeight`:

1. OS/2 `sxHeight / unitsPerEm` (version 2 or later, non-zero), read from the buffer of the font
   Minikin picks for `x`. This needs `TextRunShaper` (API 31 or later).
2. Otherwise the top of the `x` glyph's outline (`Paint.getTextPath` bounds, control points
   included, as `FT_Outline_Get_CBox`). Below API 31 this is the only source. It differs from
   Chromium for fonts whose `sxHeight` is not the height of their `x`.
3. Otherwise -1, and Rust uses `ascent * 0.56` with the rounded ascent.

Roboto's value does not change with weight in Chrome (8.453125 px at 16 px for 400 and 700),
so the static table value is used.

The Android metrics do not apply Blink's subpixel hack for Android and Linux (when the descent
rounds down, one unit moves from the ascent to the descent). The reference is desktop Chromium
(Windows, macOS), which does not apply it, so that every platform draws the same pixels. Chrome
on Android does apply it: against Chrome on the device (the table above), a line set by Roboto
at 37 px has its baseline 1 px lower than Chrome's.
