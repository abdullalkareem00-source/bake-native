---
"@bake-native/core": minor
"@bake-native/react": minor
"@bake-native/octane": minor
---

Rename native host package namespaces from `dev.bakenative` to `com.bakenative` (matching `bake-native.com`), replace `Bn*` native host/view prefixes with `BakeNative*` (public entrypoints: `BakeNativeRootView`, `BakeNativeMetrics`, `BakeNativeCustomViewRegistry`, `BakeNativeLinking`) and `Bake*` (views and internal types), and rename Rust crates and C ABI symbols from `bn-core`/`bn-jsi`/`bn_*`/`BN_*` to `bake-core`/`bake-jsi`/`bake_*`/`BAKE_*`.
