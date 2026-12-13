---
"@bake-native/core": minor
---

`@bake-native/core/clipboard`, `@bake-native/core/linking` and `@bake-native/core/share` run on iOS and macOS: the hosts register `Clipboard`, `Linking` and `Share` as built-in native modules, and `BakeNativeLinking` forwards the app's launch URL and incoming URLs to `Linking`. These three names are now runtime modules, so a package's own native module cannot use them.
