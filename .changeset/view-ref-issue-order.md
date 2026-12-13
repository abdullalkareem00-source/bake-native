---
"@bake-native/core": patch
---

A View ref write (`setTransform`, `setOpacity`) no longer shows before a commit JavaScript made
before it: the core holds the write until the host has that commit, and both appear in the same
frame. On iOS and macOS, commits and ref writes go to the screen at the end of the main run loop
turn that made them instead of waiting for the next display refresh, and a `requestAnimationFrame`
loop that also commits every frame no longer gets stuck one frame late.
