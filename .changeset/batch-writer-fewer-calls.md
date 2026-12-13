---
"@bake-native/core": patch
---

Encoding a renderer batch takes less JS work on native targets, so React and Octane updates spend less time on the JS thread. The batch bytes are unchanged.
