---
"@bake-native/core": patch
---

iOS and macOS draw glyph ink that reaches past a text box (a descender below its line box, a tall accent, an overhanging italic) as Chromium does, instead of cutting it off at the box; a box that clips (`overflow: hidden`, ...) still cuts it.
