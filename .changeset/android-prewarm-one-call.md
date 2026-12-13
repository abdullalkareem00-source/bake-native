---
"@bake-native/core": minor
---

Android: `BakeNativePrewarm.prewarm(bundle)` prewarms one bundle per call and returns its cancel (call it when the screen that would open the bundle goes away). The bundle gate opens as the main thread starts creating the first screen's views, so the first frame is not held behind the whole first commit.
