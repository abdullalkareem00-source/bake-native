---
'@bake-native/react': patch
---

On native, a `<List>` without a `style` (it scrolls with the page) keeps its rows in view after a re-render while the page is scrolled. The core's layout event gives the List's box in the viewport. The List used that box as its top in the page, so the row window ran ahead of the screen by the scroll distance and the screen went white. It now adds the page scroll, as the web path adds `window.scrollY`.
