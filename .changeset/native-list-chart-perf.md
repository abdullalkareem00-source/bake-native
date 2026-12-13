---
"@bake-native/core": patch
"@bake-native/react": patch
"@bake-native/octane": patch
---

Wire bounded-height `List` to native `UICollectionView` (`BakeCollectionList`) and `RecyclerView` (`BakeRecyclerList`), add direct zero-commit `set_custom_floats` / fixed-box `set_text` fast paths, cache frozen style objects in `style-keys.js`, and quantize page-scroll JS event dispatches.
