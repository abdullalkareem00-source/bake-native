---
"@bake-native/core": patch
---

`bake build` and `bake check` print a failed target, its diagnostics and the AOT errors on stderr (successes stay on stdout), so a script that drops the build's output still shows why it stopped. In a source checkout without cargo on PATH, a build that needs the Rust tools fails with that reason instead of `spawnSync cargo ENOENT`, and the tools a build needs come from one `cargo build`.
