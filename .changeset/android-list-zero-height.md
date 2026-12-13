---
'@bake-native/core': patch
---

On Android, a `<List>` the core lays out with no height (its rows overflow it) is now at its frame, 0 tall, as in Chromium. Before, it skipped layout and kept its old place and size (parity5 rn-migration reported it at [8, 8, 0, 0] instead of [8, 130, 374, 0]).
