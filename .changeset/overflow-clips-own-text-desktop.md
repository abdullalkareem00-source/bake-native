---
'@bake-native/core': patch
---

On macOS and Windows, `overflow: hidden` now clips an element's own text to its padding box, not only its children, so visually hidden labels (`.sr-only`, such as the "Close" label of a dialog's close button) no longer paint their text. The element's background, border and shadow are not clipped.
