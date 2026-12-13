---
"@bake-native/core": patch
---

Form controls paint an author background as Chromium does on every native target. A checkbox, radio, `Switch` or range input with `appearance: auto`, and a `<progress>`, draw only their platform look (Android and macOS / Windows painted the background under them); with `appearance: none` the checkbox, radio, switch and range paint it. On iOS a `<meter>`, an `ActivityIndicator` and date / time / color inputs now paint their background, border and radius behind the control, as a `<select>` already did.
