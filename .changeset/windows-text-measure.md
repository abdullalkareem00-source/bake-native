---
'@bake-native/core': patch
---

Windows measures text with bake-text over DirectWrite, the same measure in the desktop app, the parity5 host and the headless check: natural advances, `line-height: normal` from the font's metrics and CSS line breaking, with the app's bundled fonts searched first. Text boxes match Chromium on Windows (a 20px label is 288.46875px wide, as Chromium lays it out); the GPUI shaper's widths and the headless check's estimate differed.
