---
'@bake-native/core': patch
---

Use the same precision for the initial iOS visual viewport and its resize events. A screen with fractional point dimensions no longer reports a resize before the keyboard opens.
