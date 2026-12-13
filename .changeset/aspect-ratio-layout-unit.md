---
"@bake-native/core": patch
---

A size that comes from an aspect ratio (an `<svg>` or `<img>` with only its width set, or `aspect-ratio`) is rounded down to a LayoutUnit as in Chromium, so boxes below it are no longer a fraction of a pixel lower.
