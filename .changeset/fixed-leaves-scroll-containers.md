---
"@bake-native/core": patch
---

A `position: fixed` box inside a scroll container is no longer clipped or scrolled by it on iOS, macOS, Android and Windows: its containing block is the viewport, as in Chromium, unless an ancestor has a transform or filter. The core places its view under that containing block (the top level otherwise), paints it where the stacking context it leaves would paint, and hit-tests it in the same order. Commits under a fixed header or button keep patching only the views that changed.
