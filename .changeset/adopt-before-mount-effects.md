---
"@bake-native/core": patch
---

Keep the baked screen intact through the first commit. React portals and Octane mount effects can open dialogs and popovers on the next frame without creating extra views during adoption.
