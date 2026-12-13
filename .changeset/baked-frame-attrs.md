---
'@bake-native/core': patch
---

Preserve node attributes (such as `data-bake-text`, `data-slot`, `id`, and inline `style`) in `.baked` (`BN2B`) snapshots so frame 0 matches hydrated layout and CSS selectors without flicker.
