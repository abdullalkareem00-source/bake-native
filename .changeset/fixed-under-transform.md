---
"@bake-native/core": patch
---

A `position: fixed` box inside an element with a `transform` or `filter` is laid out against that element, scrolls with it and is clipped by the scroll containers around it, as in Chromium; absolutely positioned boxes under a static transform use it too.
