---
'@bake-native/core': patch
---

`bake_doc_layout_dump_json` now reports a box where it paints, as `getBoundingClientRect` does. A box's rect includes its own transform and its ancestors' transforms, as the bounds of its transformed corners. Before, only the layout position was reported. For example, shadcn NativeSelect's `-translate-y-1/2` chevron was 8px too low in the dump, though it was drawn in the right place. parity5 compares those rects with Chromium's.
