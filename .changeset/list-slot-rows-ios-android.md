---
'@bake-native/core': patch
---

iOS and Android: a virtualized `<List>`'s rows are where they are on screen in client rects and accessibility frames after a scroll. The UICollectionView and RecyclerView hosts report the row each slot is bound to and the list's scroll offset to the core, as the desktop host does. Before, a scrolled list kept placing each slot at its first-frame row with no scroll, so `getBoundingClientRect()` and screen-reader frames were off by the scroll.
