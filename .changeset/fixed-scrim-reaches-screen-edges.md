---
"@bake-native/core": patch
---

A `position: fixed` box at an edge of the viewport (a modal's `::backdrop` or `fixed inset-0` scrim, a `bottom-0` sheet) now reaches the screen's edge on iOS and macOS: under a native navigation bar, over the home indicator band and over the landscape safe areas, as in Chromium. The scrim stays put while the page scrolls under it, and a tap in those bands is a tap on the box (a scrim's light dismiss). A sheet's background reaches the bottom edge also when it has its own scroll area or per-side borders; a box's rounded edge (a dialog card as tall as the viewport) is not carried. Layout and `env(safe-area-inset-*)` do not change. `BakeNativeViewController` now spans its container's width and insets the page by the landscape safe area through its scroll view.
