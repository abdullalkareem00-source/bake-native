---
"@bake-native/core": patch
"@bake-native/react": patch
---

Avoid creating host views for `display: none` subtrees in `bake-core` (`apply_tree`), defer Radix `Portal` mounting during baked adoption (`__bakeAdopting`), avoid initial `cmdk` empty-state flash on adoption, and mount `AvatarImage`'s transparent probe on render 1 for zero-view adoption.
