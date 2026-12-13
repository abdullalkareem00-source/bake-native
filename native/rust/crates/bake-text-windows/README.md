# bake-text-windows

The DirectWrite `TextBackend` for the BakeNative Rust core. The shared layout in `bake-text` decides line breaks and builds line boxes. This crate resolves fonts, shapes text, finds break opportunities and draws.

| Part | DirectWrite / Direct2D API |
| --- | --- |
| Font files | `IDWriteFactory5::CreateFontSetBuilder`, `CreateFontFileReference`, `CreateFontCollectionFromFontSet`. The custom collection is searched before the system collection. |
| Font matching | `FindFamilyName`, then `GetFirstMatchingFont` (weight, italic). Generic families map to Chromium's Windows defaults: `sans-serif` to Arial, `system-ui` to Segoe UI, `serif` to Times New Roman, `monospace` to Consolas. |
| Fallback | `IDWriteFontFallback::MapCharacters` (system fallback) for characters the face lacks. |
| Shaping | `IDWriteTextAnalyzer::AnalyzeScript`, `AnalyzeBidi`, `GetGlyphs` and `GetGlyphPlacements` with natural advances. Each cluster's advance is attributed to its first UTF-16 unit, and letter-spacing is added after each cluster. |
| Line breaks | `AnalyzeLineBreakpoints` (UAX #14), with CJ (small kana and U+30FC) resolved as ID like ICU's `line-break: normal`. |
| `line_width` | None by default: layout sums the advances. `LineWidthMode::TextLayout` measures ranges with `IDWriteTextLayout` for comparison. |
| Drawing | One glyph run per item piece, in UAX #9 L2 visual order, plus underline and line-through rectangles. The `PaintTarget` is the render target's COM pointer. Color fonts: `IDWriteFactory4::TranslateColorGlyphRun` splits a run into layers, drawn with `DrawGlyphRun` (COLR layers in their palette colors, index 0xFFFF in the text color), `ID2D1DeviceContext4::DrawColorBitmapGlyphRun` (PNG / JPEG / TIFF / BGRA) or `DrawSvgGlyphRun`, so emoji from Segoe UI Emoji draw in color. A run without color glyphs (`DWRITE_E_NOCOLOR`), or a target that is not an `ID2D1DeviceContext4`, is one `DrawGlyphRun` in the text color. Only drawing changes: glyphs and advances are the shaped ones (`tests/draw.rs` checks both). |

Shaping passes no `DWRITE_TYPOGRAPHIC_FEATURES`. A feature list replaces DirectWrite's default features, including kerning. With one, the letter-spacing cases were 0.75 to 19 px off.

## Chromium corpus

Run this from `native/rust`:

```sh
cargo test -p bake-text-windows -- --nocapture --test-threads 1
```

Results on Windows 11 23H2 (DirectWrite 10.0.22621):

| Check | Passed | Result |
| --- | ---: | --- |
| Start offsets and line counts | 816 / 816 | Exact |
| Block heights | 816 / 816 | Exact |
| Maximum line widths (±0.25 px) | 816 / 816 | Maximum absolute difference 0.015625 px |
| The same corpus with `IDWriteTextLayout` line widths | 816 / 816 | Maximum absolute difference 0.015625 px |

`IDWriteTextLayout` widths and advance sums agree on 3,618 of 3,662 distinct tab-free line pieces. The rest differ for two reasons:

- A piece ends with a hyphen that kerns with the next letter in the paragraph, as in `state-of-|the`. The layout reshapes the piece alone and loses that kerning, about 0.032 em.
- A piece contains only an emoji sequence. `IDWriteTextLayout` maps it to its own fallback face instead of the bundled face (20.3 px instead of 40.6 px at 16 px).

Neither difference affects the corpus.
