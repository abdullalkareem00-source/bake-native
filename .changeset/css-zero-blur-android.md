---
'@bake-native/core': patch
---

Treat zero-radius `filter: blur(0)` as an identity no-op in `bake-css` lint on Android below minSdk 31 (still failing closed on non-zero `blur()` and `drop-shadow()`).
