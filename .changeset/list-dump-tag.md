---
'@bake-native/core': patch
---

The layout dump names a `<List>` as the plain `div` it is on the web, not a View's `bake-container`, so parity tools compare it with its web element.
