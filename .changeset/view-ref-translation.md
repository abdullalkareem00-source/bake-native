---
"@bake-native/core": minor
"@bake-native/react": minor
"@bake-native/octane": minor
---

React and Octane View refs now accept `setTransform(x, y)` to replace the transform with a translation. The native signal runtime passes both coordinates directly to the host without allocating a transform object for each frame. Large groups of sibling views also mount faster.
