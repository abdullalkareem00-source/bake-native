---
"@bake-native/core": patch
---

On iOS, a page scrolled to its end no longer stays past it when a large title collapses: the scroll offset is kept within the page's range as soon as the layout viewport grows, as Chromium clamps it, so `position: fixed` boxes keep their place at the bottom of the viewport.
