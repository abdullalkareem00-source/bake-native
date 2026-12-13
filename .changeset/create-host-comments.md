---
"@bake-native/core": patch
---

`bake create`'s iOS, macOS and Android host files name the app's renderer and entry file in their comments, and say that the app passes the generated `BakeNativeBundleModules.root()` in.
