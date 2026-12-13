---
'@bake-native/core': minor
'bake-native': minor
'@bake-native/react': minor
'@bake-native/octane': minor
'@bake-native/router-core': patch
'@bake-native/react-router': patch
'@bake-native/octane-router': patch
'create-bake-app': minor
---

Separate the `bake` CLI, compiler, bundler, and native toolchain dependencies into `bake-native`, slim `@bake-native/core` down to a zero-dependency shared runtime with consolidated exports (removing internal subpaths such as `./rn-apis` and `./rn-style`), move Octane-specific AOT checks and native view codegen into `@bake-native/octane/compiler`, and open `BakeConfig.renderer` to any renderer string.
