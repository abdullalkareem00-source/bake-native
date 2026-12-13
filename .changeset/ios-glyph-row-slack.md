---
"@bake-native/core": patch
---

iOS: text in a view at a third of a point (at 3x, often the vertically centred labels inside a list's rows) also copies its glyphs from the kept ones. Such a view's place in the document is a few millionths of a device pixel off the pixel grid, and its lines were all left to Core Text. The pixels on screen do not change.
