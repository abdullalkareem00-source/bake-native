---
"@bake-native/core": patch
---

Include the prebuilt `bake-css-lint` binary in every `@bake-native/toolchain-*` package (`darwin-arm64`, `darwin-x64`, `linux-x64`, `win32-x64`) so external apps installed from npm can run `bake check` and `bake build` for all five platforms without installing Rust or setting `BAKE_CSS_LINT`.
