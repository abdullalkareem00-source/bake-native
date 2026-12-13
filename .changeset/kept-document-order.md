---
"@bake-native/core": patch
---

A commit that only changes text, attributes or styles no longer walks the whole tree four times to look for anchored boxes, modal dialogs, the header and the tab bar. The core keeps the document order while no node is created, removed or moved, so a quote tick or a recycled list row costs less on every platform.
