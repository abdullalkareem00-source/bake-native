---
'@bake-native/core': patch
---

The Android host now places a single line of text on the baseline Chromium uses: the line's top, plus half the leading rounded down to a device pixel, plus the ascent rounded to a device pixel. Before, it used the font's unrounded ascent, so glyphs could sit up to a device pixel too high (parity5 reported text ink moved about -0.5 CSS px on a 2x device).
