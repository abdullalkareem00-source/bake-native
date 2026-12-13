---
"@bake-native/core": patch
---

Inline SVG that is not in the raster cache draws with fewer instructions, with the same pixels: a solid fill or stroke blends from a table of its color under each coverage, eight pixels at a time; a plain stroke no longer builds the tiny-skia path only dashed and hairline strokes use; and a bitmap going into the cache is packed in one walk.
