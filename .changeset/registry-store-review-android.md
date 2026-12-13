---
"@bake-native/core": patch
---

The `store-review` registry module is 1.1.0 and works on Android: `native.StoreReview.requestReview()` launches Google Play In-App Review (`com.google.android.play:review`, declared in the module's `StoreReview.native.json`), and `isAvailable()` is false on devices without the Play Store. Android builds that call it no longer fail; upgrade with `bake upgrade store-review`.
