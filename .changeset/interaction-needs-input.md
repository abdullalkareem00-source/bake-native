---
"bake-native": patch
---

`resumable: 'interaction'` now fails the build when a baked screen has no element whose input could start the app, such as a button, field or scroller. Such a screen would otherwise stay frozen. Use `resumable: true` for those screens.
