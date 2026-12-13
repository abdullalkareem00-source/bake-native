---
'@bake-native/core': patch
---

Keep overlapping positioned elements in document order above in-flow content. Respect flex and grid order when painting and hit testing. On macOS, wrap text at the allocated width and avoid painting a matching border twice.
