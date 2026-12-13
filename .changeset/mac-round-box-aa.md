---
"@bake-native/core": patch
---

macOS draws rounded boxes (border radius with a background or border, circles) with the same rasterizer as Windows, whose edges match Chromium's: background, background image and border in CSS order, with text blended in sRGB over them. The layer keeps its corner radius to clip the children; a scroll container keeps the layer's border above its content.
