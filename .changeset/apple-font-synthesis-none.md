---
"@bake-native/core": patch
---

`font-synthesis: none` applies to `@font-face` faces on iOS and macOS: a face that lacks the asked weight or style is drawn as it is, with no synthetic bold or oblique, as Chromium, Android and Windows draw it.
