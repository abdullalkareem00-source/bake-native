---
"@bake-native/core": minor
"@bake-native/react": minor
"@bake-native/octane": minor
---

Align remaining legacy `direct` names with the Signal Engine naming:
- Hoist Android host package from `com.bakenative.direct` to `com.bakenative` and rename `bake-host-android/src/direct_jni.rs` to `host_jni.rs`.
- Rename iOS UIKit source folder `native/uikit/Direct` to `native/uikit/Sources` and `BakeDirectSupport.swift` to `BakeSupport.swift`.
- Rename JS Signal Engine subpaths and helpers from `direct/` (`createMockBn`, `createOctaneDirectAdapter`, `mock-bn.js`) to `signal/` (`createMockHost`, `createOctaneSignalAdapter`, `mock-host.js`).
- Rename `tools/direct-catalog-build.mjs` to `tools/catalog-build.mjs` and the `direct-engine` check stage to `signal-engine`.
