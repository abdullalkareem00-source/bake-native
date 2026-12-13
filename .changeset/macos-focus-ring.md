---
"@bake-native/core": patch
---

macOS draws the platform focus ring on the element that matches `:focus-visible` (keyboard focus, or focus moved into an open dialog), as Chromium draws its default one: a 2 pt blue ring on the border box's edge with a 1 pt white ring outside it, following the border radius. It goes away when the focus leaves or stops being visible.
