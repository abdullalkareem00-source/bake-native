---
"@bake-native/core": minor
---

Breaking for iOS and macOS hosts: the host views no longer find the generated `BakeNativeAppModules` by name (`NSClassFromString`). It is now a plain Swift enum, and the app passes its modules where it creates the host view: `import BakeNativeAppModules`, then `modules: BakeNativeAppModules.modules()` on `BakeNativeViewController`, `BakeNativeView` or `BakeNativeHostView` (next to `views: BakeNativeAppViews.views()`). `BakeNativeModules.builtins()` is `Platform`, `Storage` and `Haptics` only, and `BakeNativeModules.appModules()` / `appProvider` are removed. Apps made by `bake create` already pass it. Run `bake native link` (or `bake build`) again to regenerate the registration.
