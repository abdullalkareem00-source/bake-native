---
"@bake-native/core": minor
---

`bake release fingerprint` (and the programmatic `@bake-native/core/fingerprint` export) computes an OTA-only compatibility fingerprint per native target over the native shell interface a bundle runs against (the runtime contract, the spec interfaces of called modules, and rendered views), ignoring implementation files and native dependencies so implementation-only changes keep OTA compatibility. `bake build` and `bake package` also include app and registry modules (including app-owned first-party modules) in per-member `requires.native` / `provides.native` signatures verified by `bake release check` and `bake native link`. `bake status` and `bake diff` label locally edited registry modules as `<version>+dirty.<hash>`.
