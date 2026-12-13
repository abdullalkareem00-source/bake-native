---
"@bake-native/core": minor
"bake-native": patch
"@bake-native/react": patch
"@bake-native/octane": patch
---

Fold `@bake-native/core/swift-ui`, `@bake-native/core/devtools`, and `@bake-native/core/testing/native-scenarios` into `@bake-native/core/host` (with lazy global hook installation in `devtools.js`), narrowing `@bake-native/core`'s package exports to 7 entries while preserving `@bake-native/react` and `@bake-native/octane` public subpaths.
