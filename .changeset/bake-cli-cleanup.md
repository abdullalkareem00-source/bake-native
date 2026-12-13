---
"@bake-native/core": minor
"create-bake-app": minor
---

Streamline and unify the `bake` CLI surface:
- Remove `--bake` from `bake build` (frame 0 is always baked unless `bake: false` in `bake.config.ts`) and remove legacy `bake native new --spec`.
- Move standalone Octane AOT checking from top-level `bake aot` to `bake check --aot`.
- Split `bake package` into explicit subcommands (`ios`, `spm`, `desktop`, `check`, `host-check`), moving `bake build --xcframework` into `bake package spm` and `bake package --standalone` into `bake package desktop`.
- Group registry module commands under `bake module <add|diff|status|upgrade|remove>` while keeping `bake add` as a top-level shortcut, and add `--json` to `module remove` and `registry build`.
- Unify target naming (`web`, `ios`, `android`, `mac`, `windows`) and `-t/--target` flags across commands, rename `native new --target` to `--kotlin-package`, rename `release fingerprint --check` to `--compare`, and replace `inspect net route --abort [CODE]` with `--abort` / `--abort-code CODE`.
- Harden option validation, exit codes (`1` for check/compare failures), `--json` output, and `bake.config.ts` forwarding across `build`, `check`, `dev`, `package`, `release`, `native`, `module`, and `inspect`.
