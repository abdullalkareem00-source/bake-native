---
'@bake-native/react': patch
'@bake-native/octane': patch
---

Fill virtual page lists from the native viewport after mounting, so the first screen has enough rows before you scroll. Keep the list's document position stable when layout updates during a scroll.
