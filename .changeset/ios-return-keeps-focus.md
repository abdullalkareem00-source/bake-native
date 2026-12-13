---
"@bake-native/core": patch
---

iOS: Return in a single-line field fires `keydown` / `keyup` Enter on the field (with its `change`), as Enter does in Chromium, and the field keeps the focus. The soft keyboard goes down only when the focus leaves the field: a tap elsewhere, `blur()`, or the field removed or hidden.
