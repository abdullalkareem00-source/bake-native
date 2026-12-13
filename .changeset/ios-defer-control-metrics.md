---
"@bake-native/core": patch
---

iOS: the first launch after an install or an OS, text size or language change no longer measures the system controls (about 0.1 s on main with SwiftUI) before the first screen when the baked first screen has none. The bake counts the first screen's controls (`manifest.json` `frame.controls`); with none, the controls are measured and sent to the core right after the first frame is committed, before JS runs. A first screen with controls, or a bundle built before this count, lays out with the measured sizes as before.
