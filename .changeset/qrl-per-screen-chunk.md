---
"@bake-native/core": patch
---

Consolidate Phase 2 Octane QRL handlers into one per-screen chunk (`chunks/qrl-screen[-<slug>]-<hash8>.hbc`), keeping emitted `.hbc` chunk counts O(screens) and reducing first-tap `evalChunk` calls to 1.
