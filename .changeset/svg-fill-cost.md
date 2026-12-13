---
"@bake-native/core": patch
---

Inline SVG paths fill with about 13% fewer instructions, with the same pixels: the analytic anti-aliased fill sorts its edges by one packed key, builds edges in place without clipping lines that are already inside the clip, and writes coverage rows eight pixels at a time.
