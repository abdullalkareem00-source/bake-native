---
"@bake-native/core": patch
---

iOS and macOS: when the core asks for the main thread from JavaScript already running on it, the
host no longer also queues a block on the main queue. That block woke the run loop once more per
commit for a second turn end with nothing to take. The output still goes to the screen at the end
of the turn that made it, and the display link idles as before.
