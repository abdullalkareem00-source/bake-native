---
"@bake-native/core": patch
---

Inline SVG and SVG images on iOS and macOS are drawn by the shared rasterizer, as on Android and Windows, so lines and curves have Chromium's anti-aliased edges instead of Core Graphics'.
