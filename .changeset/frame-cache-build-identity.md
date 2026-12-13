---
"@bake-native/core": patch
---

The on-device first-screen cache on iOS and Android now keys every screen by the app build and the OS version as well as by the bundle. iOS uses the Mach-O UUIDs of the app and of BakeNative plus the OS version. Android uses the APK's path and modification time plus the OS fingerprint. Before, an app update that kept the same bundle could open a first screen cached by the previous build, which had another core's styles, until JavaScript replaced it. A cache file name format changes now only when the name's layout changes.
