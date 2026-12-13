---
"@bake-native/core": patch
---

Inline SVG drawn again with the same source, size, scale, pixel phase and `currentColor` (a list row bound to the same item again, such as a chart) is copied from a cache of packed bitmaps instead of rasterized again, with the same pixels. The cache holds at most 4 MiB on iOS, macOS, Android and Windows, least recently used first out.
