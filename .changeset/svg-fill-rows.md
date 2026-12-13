---
"@bake-native/core": patch
---

Inline SVG fills and strokes rasterize with less work, on every platform, with the same pixels: a fill keeps the lists it needs from one drawing to the next instead of allocating them each time, the coverage of a row goes to the bitmap a row at a time instead of a pixel at a time, and an opaque color under full coverage is stored without blending. A 48-point sparkline at 3x takes about 24% fewer instructions.
