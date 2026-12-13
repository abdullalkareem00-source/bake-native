---
"@bake-native/core": patch
---

Views moved by an animation loop (only their transform changes) cost less on every frame: the core no longer runs the layout pass for them or copies their declared styles, and the Apple hosts set the transform alone instead of configuring the whole view. On stress-views' Shockwaves with 4,800 tiles, the core's restyle went from 4.5 to 1.7 ms a frame and layout from 1.0 to 0.2 ms; on a 100 Hz Mac the main thread's work per frame went from 14.2 to 6.0 ms.
