---
"@bake-native/core": patch
---

A pointer's moves within one core turn reach JS as one `pointermove` at the latest position, as Chromium aligns them to the frame, so a fast drag no longer queues a handler call per touch sample.
