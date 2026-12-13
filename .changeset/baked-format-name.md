---
'@bake-native/core': patch
---

`manifest.json` names the first-screen snapshot format `"baked"` (was `"BN2B"`) in `frame`, `frames`, `screens` and `notFound`, and `bake build` logs `Signal Engine frame.baked` / `Signal Engine first-screen snapshots` instead of naming the internal magic number.
