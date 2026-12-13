---
"@bake-native/core": patch
---

On macOS and iOS, CSS animations and transitions follow a driven clock (`BAKE_CLOCK=driven`, `bake inspect clock advance`): each starts at the clock time of the frame that started it and is shown at the clock's time after every step, instead of staying at its first frame. `bake inspect capture [png]` (debug apps) returns the root view as on screen at the clock, with a hash, for tests that compare pixels.
