---
"@bake-native/core": minor
---

iOS and macOS: a screen takes its native modules as one registry, `modules:`, from the generated `BakeNativeBundleModules.root(...)` (the first-party and registry modules plus the app's own for that screen). `appModules:` and the module arrays are gone: replace `modules: BakeNativeBundleModules.root(...), appModules: appModules` with `modules: BakeNativeBundleModules.root(...)`, and an app-layer `BakeNativeModuleRegistry(entries: BakeNativeBundleModules.entries)` with `BakeNativeBundleModules.root()`. On macOS, `timeLimitMs`, `builtinModules` and `storageScope` leave the public initializers, as on iOS.
