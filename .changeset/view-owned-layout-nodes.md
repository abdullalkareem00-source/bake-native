---
"@bake-native/core": patch
---

Native views now own the layout node created for them by the Rust engine. Baked screens keep their nodes when React or Octane takes over. Rebuild the native host and its toolchain together for the updated host contract.
