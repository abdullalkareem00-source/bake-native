---
"@bake-native/react": patch
"@bake-native/core": patch
---

Android `BakeNativeRootView.layoutDumpJson()` now computes the transformed 4-corner axis-aligned bounding box (matching Chromium `getBoundingClientRect()` for rotated views such as `ResizableHandle`) and preserves `bake-core`'s `lines == 0` for clipped zero-line boxes (`.sr-only`). Also assigns a render-1 fallback index to `SliderThumb` in `@radix-ui/react-slider` so `.baked` frame 0 places thumbs at their initial percentages without `display: none` (`viewsCreatedOnAdopt == 0`).
