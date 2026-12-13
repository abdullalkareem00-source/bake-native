# Threads and errors of native module specs

> **TL;DR** The glue calls sync members on the JS thread and `Promise` members on a background thread. An implementation hops to main itself; a sync one never waits for main. A thrown code reaches JS as `err.code`, else `E_NATIVE`.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

The spec says only what JS sees: sync or async.
An author still has to know which thread runs their code, how to reach main, and what JS gets when they throw.
Part of [Native module specs](../native-module-specs.md).

No host runtime runs these contracts today; the main page says what hosts run instead.

## Decision

The glue calls each member on a fixed thread; an implementation that needs another one says so in its own language.

| Member | The glue calls it on | To reach the main thread |
|---|---|---|
| sync method | the root's JS thread, inside the JS call | queue the work, do not wait: Swift `DispatchQueue.main.async`, Kotlin `Handler(mainLooper).post` or `runOnUiThread`, Rust the host's UI post |
| `Promise` method | a background thread; the promise settles on the JS thread | Swift: mark the implementation `@MainActor`; Kotlin: `withContext(Dispatchers.Main)`, or `suspendCoroutine` and a post; Rust: the host's UI post |
| `readonly` constant | the JS thread, once, at install | none |

**A sync method must not wait for main.** The JS thread would block on main while main may wait for JS (a layout, a synchronous call into the root): a deadlock.

Return at once and queue the UI work, or make the method async.
The generator does not stop this; the generated docs of each member say it.

A Swift `@MainActor` implementation satisfies the nonisolated async requirement, and Swift hops to main.
That compiles in Swift 6 when parameter and result types are `Sendable`.
Every generated record and enum is `Sendable` (`BakeNativeAny`, the `unknown` value, holds immutable JSON-like values).

| Side | Throw | JS gets |
|---|---|---|
| Swift | `throw BakeNativeModuleError(code: "E_PERMISSION", "...")`; any other `Error` | `err.code` = the code; `E_NATIVE` otherwise |
| Kotlin | `throw BakeNativeModuleError("E_PERMISSION", "...")`; any other exception | the same |
| Rust | `Err(ModuleError::new("E_PERMISSION", "..."))` | the same |
| Web (`.web.ts`) | an `Error` with a string `code`, or any other value | the same |

Messages are labeled with the member: `Share.share: ...`.
An argument that does not convert is `E_ARGUMENT`, before the implementation runs.
Fields a record does not declare are ignored.

On the web, `bake build` writes `.bake/native/web/<Name>Spec.js` for each app module with a `.web.ts` implementation.
`@bake-native/core` checks each call against it before the web implementation runs, with the hosts' codes and messages.
The calls in `tests/native-specs/argument-errors.json` are the shared cases; today only the web tests run them.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | The web rejects each shared bad call with the hosts' message | `pnpm exec vitest run packages/core/native-scenarios.test.ts` | `2 passed` | ✅ 2026-12-12 |
| E2 | An implementation error is labeled and keeps its code, else `E_NATIVE` | `packages/core/native-args.js:169-174` | the error `${path}: ${message}`, with `code` kept or `'E_NATIVE'` | ✅ 2026-12-12 |
| E3 | A bad argument is `E_ARGUMENT` before the implementation runs | `packages/core/native-args.js:206` | `{ code: 'E_ARGUMENT' }` | ✅ 2026-12-12 |
| E4 | Each generated Rust member says its thread | `packages/core/src/native-specs.ts:1451-1453` | Rust: `Called on a worker thread` and `Called on the JS thread, inside the JS call` | ✅ 2026-12-12 |
| E5 | `@ui` is refused and names the per-language way | `pnpm exec vitest run packages/core/native-specs.test.ts -t "what a spec cannot say"` | `1 passed` (asserts `@ui is gone`) | ✅ 2026-12-12 |
