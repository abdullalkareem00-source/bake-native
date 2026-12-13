---
'@bake-native/core': patch
---

macOS desktop: the GPUI host reports the metrics of the font its measure uses (GPUI's CoreText text system) to the core, so inline text sits on its block's strut there too, as on Windows.
