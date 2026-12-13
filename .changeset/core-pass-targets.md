---
"@bake-native/core": patch
---

A commit that restyles a few nodes no longer walks the whole document to place images, sticky and fixed boxes, and anchored boxes. The core keeps the nodes each of those passes can change, as the style phase changes them, and the passes look only at those. Binding a list row on the 5,000-coin list takes about 3% fewer core instructions on the Mac.
