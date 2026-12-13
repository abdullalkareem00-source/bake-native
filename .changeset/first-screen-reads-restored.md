---
'@bake-native/core': patch
---

A baked native first screen fails the build again when its first render reads a value the bake cannot know. Since the Direct cutover, `bake build --bake` (and every native React or Strong build) rendered the first screen without the bake's traps, so `Date.now()`, `Math.random()`, `Intl`, `alert()` / `confirm()` / `prompt()`, the host's props or a root prop without a default were baked silently. Each such read is a `first-screen-read` error again, at its place in the app's sources, with the fix. Strong builds also fail such reads in module initialization.
