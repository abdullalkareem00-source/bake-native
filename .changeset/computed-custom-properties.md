---
"@bake-native/core": minor
---

`getComputedStyle(el).getPropertyValue('--name')` reads custom properties on native targets, with `env()` replaced as Chromium does. Set `--safe-top: env(safe-area-inset-top)` on `:root` and read the safe-area insets as numbers in JavaScript, on every target. A bundle that reads one requires a runtime that answers them (`requires.globals`: `custom-properties`). `getComputedStyle(document.documentElement)` is a build error on native targets; pass an element from a ref.
