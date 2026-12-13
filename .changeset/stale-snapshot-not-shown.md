---
"@bake-native/core": patch
---

A first-screen snapshot (`app.baked`) baked from another `app.hbc` is never shown: when an update replaces `app.hbc` but not `app.baked`, the runtime compares the two before the first screen (56 bytes of `app.hbc`, about 25 µs) and mounts from JS instead of showing the old build's screen and then switching. The prewarm skips such a snapshot too.
