---
"@bake-native/core": patch
"@bake-native/octane": patch
---

Signal bindings on the inline `transform` or `opacity` of Octane `View`, `Text` and `Image` now take the direct update path. Before, `bake build` and `bake aot --direct` only counted intrinsic elements, so an app whose bindings were all on built-in views sent every change through the batch. `direct.exclude` now covers their styles too.
