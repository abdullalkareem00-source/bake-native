---
"@bake-native/core": patch
---

On iOS and macOS a screen with a first-screen snapshot loads its app.hbc while main creates the snapshot's views, instead of after the first frame is committed. JS takes over sooner: on the simulator, 15 ms sooner for norrow and 26 ms for the showcase (p50). The first frame is the same, with no blank frame.
