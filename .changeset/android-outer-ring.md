---
'@bake-native/core': patch
---

Paint spread-only `box-shadow` rings (`border_is_ring`, packed in `AppliedVisual::border_curve` bit 1 -> Android `borderStyle` bit 9) outside the border box on Android using an even-odd path with spread corner radii (zero C ABI or Kotlin public API changes), matching Chromium, GPUI, and UIKit.
