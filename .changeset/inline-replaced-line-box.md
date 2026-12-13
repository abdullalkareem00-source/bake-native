---
"@bake-native/core": patch
---

A block whose only content is an inline `<svg>` or `<img>` now sits on a line box with its parent font's strut, as in Chromium: the image rests on the baseline and the block is as tall as the font and line-height need. The inherited `overflow-wrap` / `word-break` check no longer fails such an icon wrapper, which has no text to break.
