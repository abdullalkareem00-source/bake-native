---
"@bake-native/core": patch
"@bake-native/octane": patch
---

Upgrade to unpatched Octane 0.34.0 (removing `patches/octane@0.32.2.patch`) now that `driver.mutations` and `capabilities.mutableBatches` are upstream, and align `@bake-native/octane` and Signal Engine host mutations with Octane 0.34.0's contract.
