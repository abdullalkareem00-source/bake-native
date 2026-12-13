---
'@bake-native/core': patch
---

Honor inline `display` and `textAlign` styles on `<button>` elements (such as `<Pressable>`): inline `display: flex` now disables `<button>`'s UA intrinsic centering (`align-items: center` / `justify-content: center`) in both the CSS cascade and zero-CSS paths, and inline `text-align` propagates through `inherit_inline_style` into descendant CSS resolution so UA `button { text-align: center }` no longer leaks into child `<Text>` nodes.
