# bake add: the OTA fingerprint and per-member signatures

> **TL;DR** `bake release fingerprint` hashes the native interface a bundle needs, never the implementation. An implementation-only edit keeps OTA updates compatible; a spec change does not. Proof: the interface and per-member tests in `fingerprint.test.ts` pass.

Status: Done · Owner: gronxb · Date: 2026-12-12 · Type: reference

Part of [bake-add.md](../bake-add.md). Code: `packages/core/cli/fingerprint.ts`, `src/fingerprint.ts`, exported at `@bake-native/core/fingerprint`.

## Problem

Apps edit registry module sources, so one module version can mean many native binaries.
An OTA server must still know which bundles run in which shell, without rebuilding to find out.

## Decision

The fingerprint is computed per native target from the app's sources.
Its input is what `bake check` computes as `manifest.json` `requires`: `buildTargets` with `checkOnly` returns it as `surface`.
So the hash from sources matches the built manifest.

| In the hash | As |
|---|---|
| the runtime contract | `runtime-provides.json` without its version (host protocol range, batch stream, seed and ops, events, style, globals) and `compat.json`'s Hermes bytecode |
| first-party runtime modules in `requires.modules`; `bake build` leaves out a name the app owns in `native/`, such as `Clipboard` | `<Name>@runtime <version>` |
| app and registry modules the bundle calls: `requires.nativeModules`, `optionalNativeModules`, owned modules in `requires.native` | `moduleInterface(spec)`: one canonical line per member (`member echo:asyncFunction(string)->string`, plus `throws` codes), records, enums and unions; docs and parameter names left out; members and types sorted |
| views in `requires.views` | their signature |
| `--native-version` and `--extra-source` files | the value, the file hashes |

Implementations, native dependencies and the registry version or `+dirty` label are left out on purpose.
A bundle runs in every shell with the same interface, so the hash changes only when a module's interface does.
The label goes into each module source's `reasons` only.

The output is a generic `{ engine, hash, sources }`, so any OTA tool or build adapter can use it.
`engine` is `bakenative/ota-interface@1`. Sources sort by `<type>:<id>`.

The hash is sha256 over the engine and each source's type, id and hash.

### Per-member signatures (micro-native compatibility)

| Step | Writes or checks |
|---|---|
| `bake build` | `requires.native` in `manifest.json`: a signature per called member of app and registry modules, owned `Clipboard`, `Linking`, `Share` and `Haptics` included |
| `bake package` | the same signatures in `BakeNativePackage.json` `provides.native` |
| `bake release check`, `compat.check`, `bake native link` | adding members keeps old bundles compatible; removing or reshaping a called member fails closed |


## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Interface only, owned first-party names, digest, dirty labels, per-member checks | `pnpm exec vitest run packages/core/fingerprint.test.ts -t "^(?!CLI:)"` | `8 passed`, 1 skipped | ✅ 2026-12-12 |
| E2 | The engine id | `packages/core/src/fingerprint.ts:38` | `FINGERPRINT_ENGINE = 'bakenative/ota-interface@1'` | ✅ 2026-12-12 |
| E3 | Reshaping a called member refuses the update | `packages/core/fingerprint.test.ts:243-251` | `native.Clipboard.getString: signature changed`; adding `clear()` stays `ok` | ✅ 2026-12-12, in E1 |
| E4 | The CLI and `otaFingerprint` | `pnpm exec vitest run packages/core/fingerprint.test.ts -t "CLI: bake status"` | `1 passed`, 8 skipped | ❌ 2026-12-12: 1 failed. Its `bake release fingerprint` builds `bake-css-lint` with cargo; under Git Bash `link.exe` resolved to coreutils `link` |
