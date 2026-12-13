---
'@bake-native/core': patch
---

Implement CSS `field-sizing: fixed | content` in `bake-css` and `bake-core` so `<textarea>` and `<input>` size live to their text value or placeholder (clamped by `min-height`/`max-height` and container width), burning down `examples/react-shadcn` `css.webOnly` from 28 to 27.
