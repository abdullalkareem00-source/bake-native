---
"@bake-native/core": patch
"@bake-native/octane": patch
---

Upgrade Octane to 0.32.2 and optimize the Octane native runtime path: disjoint sibling updates commit in one batch without re-rendering parents, built-in View/Text/Image components avoid wrapper owners and runtime target branches, List adds optional signal-driven `renderSlot`, host handles share prototypes with lazy listener maps, and `bake-core` deduplicates already-baked scoped stylesheets.
