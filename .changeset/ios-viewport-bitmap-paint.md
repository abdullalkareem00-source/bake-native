---
"@bake-native/core": patch
---

Reduce iOS scrolling CPU by deferring offscreen bitmap painting. Unclipped text and filtered content keep their paint margin so glyphs and shadows remain visible at viewport edges.
