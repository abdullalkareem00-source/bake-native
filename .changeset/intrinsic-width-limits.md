---
'@bake-native/core': minor
---

Native targets lay out `min-width` and `max-width: min-content | max-content` as Chromium does: the box is limited to its own intrinsic width, measured from its content without its own width limits, and the limit follows the content when it changes. shadcn/ui NavigationMenu's `flex-1 max-w-max` root stays at its items instead of filling the row. `fit-content` and `stretch` in min-width / max-width, and the keywords in min-height / max-height / flex-basis, are still the `css-intrinsic-size` lint.
