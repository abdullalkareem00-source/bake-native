---
"@bake-native/core": patch
---

iOS: `BakeNativeMetrics.bakedFrameFile` names the bundle file the baked first screen came from (`frame.baked`, `frames/<screen>.baked`, or `app.baked` from a bundle without manifest.json), empty when none was loaded.
