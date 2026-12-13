---
'@bake-native/core': patch
---

A rounded box with unequal adjacent border widths (`border-width: 2px 8px; border-radius: 10px`) now shapes each axis of its inner corner like Chromium: the horizontal radius shrinks by the left/right border and the vertical radius by the top/bottom border, so a `padding-box` background and the inner edge of the border match the web on iOS, Android, macOS and Windows. A solid border with unequal side widths is drawn as a ring of those widths instead of one uniform width.
