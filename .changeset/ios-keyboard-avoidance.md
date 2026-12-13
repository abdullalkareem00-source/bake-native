---
'@bake-native/core': minor
---

On iOS, the focused text field stays in sight above the keyboard, as Chromium keeps a focused field in the visual viewport on a phone. A field focused while the keyboard is already up is now scrolled into view too (only a keyboard frame change did it before). A field in a `position: fixed` box, such as a composer at the bottom of the screen, is no longer left under the keyboard: the page pans up with the keyboard so the box sits right on it, and `visualViewport.offsetTop` reports the pan, as in Safari. The page moves with the keyboard's own animation curve.
