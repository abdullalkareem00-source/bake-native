---
"@bake-native/react": patch
---

`List` renders only the slots whose row changed when the window moves. The List itself and the slots that keep their row are no longer rendered on scroll, which cuts the JavaScript work of a row rebind.
