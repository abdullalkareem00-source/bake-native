---
"@bake-native/core": patch
---

iOS: when the baked first screen has system controls, the first launch after an install, an OS update or a text size or language change measures only the kinds of control on that screen (`manifest.json` `frame.controlKinds`) before the first frame. The rest are measured after it. For a first screen with a single switch, this means one control kind is measured before the first frame instead of eleven. A bundle built before this field lays out with every size as before.
