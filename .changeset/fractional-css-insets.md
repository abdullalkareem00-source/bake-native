---
'@bake-native/core': patch
---

Resolve fixed CSS offsets in layout units before snapping a positioned element to the device pixel grid. This keeps chart markers aligned when their parent starts at a fractional position.
