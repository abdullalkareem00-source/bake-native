---
'@bake-native/core': patch
---

The Android host now rounds a font's ascent and descent to a device pixel, as Chromium does, instead of to a whole CSS px. For example, a 15px Bake Parity Sans span at 2x is 22 tall (17.5 + 4.5), the same as in the Android WebView; before, it was 21. Text measurement uses the same line height. On a Samsung A18 at 2x, this clears parity5's text-height structure differences in react-view-defaults, rn-migration and rn-parity-suite.
