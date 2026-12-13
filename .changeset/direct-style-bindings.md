---
"@bake-native/core": patch
---

A signal bound to an element's inline `transform` or `opacity` (`style={{ transform: t$ }}`, with a numeric transform from `@bake-native/core` or a number) now moves the native view without an Octane update, a batch or a commit, wherever nothing else owns that property (no transition, animation, `translate` / `rotate` / `scale` or overriding rule). Apps change nothing; every other case keeps the batch path. `bake aot --direct` lists which values take it.
