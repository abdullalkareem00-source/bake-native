---
'@bake-native/core': patch
---

Native targets support the two-value logical border shorthands `border-block-width`, `border-block-style`, `border-block-color`, `border-inline-width`, `border-inline-style` and `border-inline-color`. Tailwind v4 writes them for `border-y` and `border-x`. The block ones set the top and bottom sides. The inline ones set inline-start then inline-end, which follow the element's `direction`.
