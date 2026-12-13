---
"@bake-native/core": patch
---

A view moved by a new inline `transform` string on every frame (React state driving `style.transform`) costs about half as much in the core's commit: a plain list such as `translate(12px, 40px) rotate(30deg)` is read in place instead of being split into strings, and the view's style gets the new transform without being copied.
