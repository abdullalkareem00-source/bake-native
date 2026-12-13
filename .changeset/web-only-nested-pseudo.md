---
"@bake-native/core": patch
---

A pseudo-class listed under `css.webOnly` now also leaves out a selector that has it inside `:is()`, `:where()` or `:not()`, as Tailwind's `group-has-*` and `has-*` variants write `:has()`. Before, those selectors stayed build errors.
