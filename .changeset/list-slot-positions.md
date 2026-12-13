---
'@bake-native/core': patch
---

A virtualized `<List>`'s rows are where they are on screen in client rects, accessibility frames and the layout dump: row i of the first frame sits i row heights down the list, and after a scroll a slot sits at the row the host's recycler bound it to, less the list's scroll. Before, every slot reported the list's own top, so screen readers and `getBoundingClientRect()` put all rows on top of each other. Hosts report the bound row with `bake_node_set_list_slot_row`.
