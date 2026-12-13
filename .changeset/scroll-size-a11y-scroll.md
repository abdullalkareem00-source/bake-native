---
'@bake-native/core': patch
---

`element.scrollWidth` and `element.scrollHeight` are the box's client size plus how far its content reaches past it (CSSOM View), from the core's layout; they were the box's own size. An element inside a scrolled box reports its accessibility frame where the box shows it (Chromium's AX bounds), not where it would be unscrolled. On the desktop targets a wheel moves an inner scroller only within its range, and at its edge the scroll passes to the box around it (scroll chaining), as in Chromium; it used to scroll past the content's end.
