---
'@bake-native/core': minor
'@bake-native/react': minor
'@bake-native/octane': minor
---

Extend `bake add` and the official module registry to support custom views (`kind: "view"`) with first-class TypeScript/TSX client wrappers (`role: "client"`), deterministic `customViewTypeId(name)` / `defineCustomView` helpers, `BakeNativeCustomView` intrinsic auto-height reporting on iOS/Android/Rust, and automatic `BakeNativeAppViews.registerCustomViews()` generation in `bake native link`.
