---
"@bake-native/core": patch
---

Inline SVG rasterizes with less work around the drawing itself, on every platform, with the same pixels: an `<svg>` drawn into a bitmap of its own box no longer builds a clip mask that clips nothing, a thread reuses the scratch memory of its last drawing, and a stroke's outline is clipped and sorted without a heap allocation per line. A 48-point sparkline at 3x takes about 17% fewer instructions.
