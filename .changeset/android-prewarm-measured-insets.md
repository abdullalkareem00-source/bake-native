---
"@bake-native/core": patch
---

Android prewarm can reuse a layout started at process creation when the Activity opens the same learned viewport. A view below native window chrome can prepare an on-device frame using its original cache slot and lay it out with its placed insets.
