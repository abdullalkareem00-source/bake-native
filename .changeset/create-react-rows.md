---
"@bake-native/core": patch
---

The React app from `bake create` draws its task and inbox rows with their padding and background on every target: the row is a `View` with the `row` class inside the `Pressable`, and its direction is in `style`.
