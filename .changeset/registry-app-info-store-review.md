---
"@bake-native/core": patch
---

The official registry has two new modules: `app-info` (`native.AppInfo`: the app's version, build number and id, and the device's model, name and OS, as constants) and `store-review` (`native.StoreReview`: ask the OS for its store rating prompt). Add them with `bake add app-info store-review`.
