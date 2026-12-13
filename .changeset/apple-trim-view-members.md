---
"@bake-native/core": patch
---

iOS and macOS: the frame cache events (`onFrameCache`, `FrameCacheEvent`, `frameCacheLookupNs`) and `refreshE2EDump` are measurement hooks under `@_spi(Testing)`; `headerItemPressed`, `tabSelected`, `pageTabBarController` and macOS `appliesTabBarToWindow` are host internals. `appliesHeaderToWindow`, `canvasBackground` and `contentHeight` (with their callbacks) stay public: embedded views use them.
