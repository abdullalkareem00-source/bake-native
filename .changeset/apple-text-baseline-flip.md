---
"@bake-native/core": patch
---

iOS and macOS draw right-to-left text whose glyphs have vertical offsets (Arabic dots and harakat, Hebrew points) on its baseline, where Chromium draws it: a line of such text was drawn up to a few px low.
