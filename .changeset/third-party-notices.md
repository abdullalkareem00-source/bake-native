---
"@bake-native/core": patch
"@bake-native/screens": patch
---

Every package now ships `THIRD_PARTY_NOTICES.txt` with the license of each third-party component it contains: the npm packages bundled into the `bake` CLI, the fonts and template files of `@bake-native/core`, and, in the toolchain packages, the Rust crates, the Rust standard library, Hermes and its bundled libraries, and the C/C++ runtime of the platform. The bundled packages' license files no longer ship as separate `dist/LICENSE-*` files.
