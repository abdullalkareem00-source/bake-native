---
"@bake-native/core": patch
---

A popover anchored to an element inside a `position: fixed` box (a trigger in a full-screen panel or a dialog) now opens next to that element on native targets when the page under it is scrolled. Before, it was placed at the element's unscrolled document position, off screen.
