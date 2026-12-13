---
"@bake-native/core": minor
"bake-native": minor
---

Unify registry and scaffolded module specs (`<Name>.native.ts`) on `NativeModuleRegistry.getEnforcing<Name>('<Name>')` instead of ambient `export declare const` synthesis, add CJS cross-chunk linking for spec bindings, recommend `NativeModuleRegistry.get<Name>('<Name>')` for optional calls, and remove the redundant `Haptics.supported` constant.
