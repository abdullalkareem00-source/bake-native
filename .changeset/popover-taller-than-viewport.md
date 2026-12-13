---
"@bake-native/core": patch
---

A popover nobody positioned that is taller than the viewport is centered as in Chromium: it overflows above and below the viewport (its equal auto margins go negative in the block axis) instead of starting at the top.
