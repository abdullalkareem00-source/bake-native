---
"@bake-native/core": patch
---

Route native `BakeNativeCustomView` custom events (`customTypeId >= 100`) to `onCustomEvent` listeners with preserved event `type` and parsed JSON `detail`/`nativeEvent` in `signal-driver.js`.
