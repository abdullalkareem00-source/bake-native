---
'@bake-native/core': patch
---

Improve iOS 3x UIKit visual parity with Chromium: floor positive border widths to whole device pixels (min 1 device px) in `bake-core` matching Blink `SnapBorderWidth`, align single-line `BakeText` baselines to Blink's floored device-pixel half-leading at high DPI, clip `white-space: nowrap` without ellipsis, truncate line-clamped text at word boundaries, fix UIKit `CALayer` box-shadow double alpha and Gaussian sigma (`blur * 0.5`), default `BakeNativeRootView` canvas background to white when no dark root background is set, and capture parity5 iOS dumps in 8-bit sRGB with zero safe-area insets and stateful action cell support (`modal-open`).
