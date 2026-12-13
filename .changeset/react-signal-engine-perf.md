---
"@bake-native/core": patch
"@bake-native/react": patch
---

Optimize `@bake-native/react` on the Signal Engine path: freeze converted `StyleSheet` host styles to hit style/CSS caches, cache single-property `[sheet, inline]` style overlays, bypass batch command allocation for in-place text/style/chart updates on live Signal Engine nodes, cache pair-diffs for frozen style maps, skip idle post-batch microtasks, and cache `SignalViewRef` node records for direct `setTransform` writes.
