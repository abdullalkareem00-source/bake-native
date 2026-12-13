---
"@bake-native/core": patch
---

iOS: a scroll no longer measures where every off-screen view with a waiting bitmap is. Each waiting bitmap keeps its view's box, and only the ones at or under a view that moved are measured again, so a scroll tick or a buffer that moves nothing walks no view tree for them.
