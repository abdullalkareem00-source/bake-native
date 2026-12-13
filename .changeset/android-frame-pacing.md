---
"@bake-native/core": patch
---

On Android, animated views prepare their updates before the display refresh and can draw a main-thread commit in the upcoming traversal.
