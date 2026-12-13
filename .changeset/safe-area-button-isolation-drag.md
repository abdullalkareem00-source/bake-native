---
"@bake-native/core": patch
---

Respect safe-area insets (including horizontal cutouts and side bars) by default in iOS and Android hosts with opt-in `ignoresSafeArea`, isolate screen theme/window chrome by default (`syncsHostSystemChrome` / `syncsHostWindowChrome`), keep blockified `<button>` text vertically centered while respecting `text-align`, and fix inline `style.transform` CSS transitions, `transition: none` cancellation, and rotated-view pointer coordinates.
