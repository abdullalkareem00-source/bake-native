---
"@bake-native/core": minor
"bake-native": minor
"@bake-native/react": minor
"@bake-native/octane": minor
---

Use `NativeModuleRegistry.get<T>(name)` to look up an optional host module or `getEnforcing<T>(name)` to require it. The CLI tracks these lookups in the bundle manifest. Handwritten interfaces type calls without generating native code.
