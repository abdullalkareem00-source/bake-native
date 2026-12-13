---
"@bake-native/core": minor
"create-bake-app": minor
---

Enable single-codebase Micro-Native greenfield and brownfield packaging: allow `app` in `bake.config.ts` alongside `bake package ios|android|spm`, add `bake package android` for runtime-free feature AARs verified by `checkAar`, update iOS XCFramework packaging to `BakeNativeRootView` with both full-screen and inline (`fitsContent: true`) embedding, and add `package:ios` / `package:android` scripts to `create-bake-app`.
