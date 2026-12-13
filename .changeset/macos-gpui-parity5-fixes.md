---
"@bake-native/core": patch
"@bake-native/react": patch
---

Improve macOS GPUI and core CSS/Radix rendering parity with Chromium:

- Preserve `GPOS` kerning when painting `letter-spacing` in GPUI, apply gamma-2.0 alpha compensation for light-on-dark monochrome glyph compositing, avoid double-multiplying `box-shadow` alpha, and render truncated ellipsis with the font's raw `cmap` glyph matching Blink.
- Preserve outer spread `box-shadow` rings alongside explicit CSS borders, set `:focus-visible` when focusing text-editing inputs, classify empty flex/grid `<span>` elements as zero-height boxes, and emit anonymous text runs inside mixed containers in `layout_dump_json`.
- Align Radix `RovingFocus` (`data-active`), `FocusScope` (initial focus on first tabbable descendant), and empty Sonner `Toaster` DOM structure with web behavior.
