---
"@bake-native/core": patch
---

Android records fewer off-screen children when drawing a list for the first time. A newly attached screen below native window chrome can use its final system-bar overlap for the initial snapshot layout. Solid boxes with equal corner radii use a single rectangle drawing command.
