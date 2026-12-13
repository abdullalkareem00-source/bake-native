---
'@bake-native/react': patch
---

Position Radix Slider thumbs with CSS percentage transforms instead of post-layout `offsetWidth` measurements so frame-0 snapshots and hydrated frames match without flicker.
