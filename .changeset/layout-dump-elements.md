---
'@bake-native/core': patch
---

The parity layout dump lists the elements the web dump lists: a `<Text>` inside a View or another Text is its own node (it was folded into its parent's text, so parity5 reported Chromium's span as missing on native), string children have no path, and an element with element children has no text of its own.
