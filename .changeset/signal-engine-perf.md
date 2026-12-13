---
"@bake-native/core": patch
"@bake-native/react": patch
---

Optimize Signal Engine runtime across Rust core, JSI, iOS UIKit, Android, and JS reconcilers with direct transform fast paths (`__bn.translate`), fixed-box text layout skipping, native vector SVG polyline rendering, bounded image/SVG caches, and async SF Symbol tab bar resolution.
