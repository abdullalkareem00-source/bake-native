---
"@bake-native/core": patch
---

A `<label>` names its control on every native target as Chromium does. `htmlFor` / `for` now reach the core (the signal driver dropped them, so `<label htmlFor="name">` named nothing), and the core names every labelable element (a `<button>`, so Radix's `<button role="checkbox">`, `role="switch"` and `role="radio"`, an input, select, textarea, meter or progress) from the label its `for` points at or the label that wraps it as its first labelable descendant, before the element's own text. A `<div role="checkbox">` is not labelable and takes no name from a label; a label with `for` no longer names its own descendant. A label that mounts, changes its text or `for`, shows or hides (a hidden label names nothing, as in Chromium; a Radix Popover's content mounts hidden until it is placed), or goes away later renames its control.
