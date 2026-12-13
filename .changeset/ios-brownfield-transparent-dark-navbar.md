---
'@bake-native/core': patch
---

On iOS, a full-screen dark BakeNative page now uses Apple HIG's transparent `scrollEdgeAppearance` and UIKit default translucent `standardAppearance`/`compactAppearance` paired with per-view-controller `overrideUserInterfaceStyle = .dark` (saved and restored on detach, pop, partial-screen shrink, or switching to a light page) instead of painting a flat opaque dark navigation bar. Works identically on frame 0 from `.baked` and after hydration, preserves iOS 26 Liquid Glass and seam-free interactive swipe-back, and keeps `ScreenViewController` pinned edge-to-edge so the page background fills behind the transparent navigation bar from `y = 0` while content stays inset below `safeAreaInsets.top`.
