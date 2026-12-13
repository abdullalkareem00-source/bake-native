---
"@bake-native/core": patch
---

The `linking` registry module is 2.1.0: `native.Linking.openSettings()` opens the system settings for the app (where the user turns a denied permission back on), and `openNotificationSettings()` its notification settings, on iOS, Android, macOS and Windows; the web rejects with `E_UNAVAILABLE`. Apps with linking 2.0.x get them with `bake upgrade linking`.
