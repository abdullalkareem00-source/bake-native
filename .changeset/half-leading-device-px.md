---
'@bake-native/core': patch
---

Inline text half-leading in `bake-core` is now floored to whole device pixels (`Doc::dpr`) in 1/64 device-px LayoutUnits instead of whole CSS pixels, matching Chromium's `CalculateLeadingSpace`. This fixes fractional half-leading at 2x/3x and eliminates float32 unzoom noise at 3x that shifted inline boxes (such as the `rn-migration` badge `<span>`) up by 1 CSS px on iOS.
