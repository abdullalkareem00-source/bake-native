---
"@bake-native/core": patch
---

iOS: a text bitmap copies the glyphs Core Graphics already drew at the same position instead of rasterizing them again. The kept glyph pixels take at most 4 MB, least recently used out first. On iOS 26 and 27; the pixels on screen do not change.
