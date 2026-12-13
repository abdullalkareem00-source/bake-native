---
"@bake-native/core": patch
---

A right-to-left document wider than the screen starts at its right end on iOS, macOS, and Android, as in Chromium: the page's overflow on the left is scrollable, overflow on the right is not, and fixed boxes stay where they are. `getBoundingClientRect` and `offsetLeft` read Chromium's values (negative toward the left). A baked first screen starts there too.
