# package.json "bakenative" holds strictAot, package and views

> **TL;DR** Three keys of `package.json` `"bakenative"` are read, each by one function in `@bake-native/core`. `strictAot` and `package` move to `bake.config.ts` ([plan](../bake-config.md)); `views` has no plan yet.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

The [move plan](../bake-config.md) needs the exact list of what `"bakenative"` holds and who reads it.
The previous list said there was no `views` field and that two examples used `"bakenative"`; both are out of date.

## Decision

These are the keys, read in `packages/core`:

| Key | Shape | Read by | Commands |
|---|---|---|---|
| `strictAot` | `boolean`; only `false` changes anything | `aot-check.ts` `strictAotConfig` / `resolveStrictAot` | `bake build`, `bake package`, `bake dev`, `bake aot`, `bake check` |
| `package` | `{ name, id, version, modules, schema, requires, runtime, nativeBuild, thirdParty, android }` | `src/package.ts` `packageConfig` | `bake package`; `bake build` and `bake check` for the ios target (package id, native signatures, runtime range); `bake package check`; `bake package host-check` with an app directory |
| `views` | `{ <Name>: { apple?, android? } }`: a directory per platform family | `src/native-views.ts` `viewCatalog` | `bake build`, `bake dev`, `bake package`, `bake check`, `bake native types`, `bake native link` |

Nothing else in `"bakenative"` is read.
`views` overrides the default implementation directory of an app-declared view, `native/views/<kebab-name>/<family>`.

There is no `modules` field. The app's own native modules are `package.modules`, a directory.
The first-party modules a host links come from the bundle's `manifest.json` (`requires.modules`), not from configuration.

`packageConfig` is internal: the library entry `src/index.ts` exports only `defineConfig` and the config types.
`package.json` `name` (its last `/` segment) and `version` are the defaults for `package.name` and `package.version`.

Who sets `"bakenative"` in this repository:

| Directory | Keys |
|---|---|
| `examples/showcase`, `examples/norrow` | `package` |
| `examples/native-view`, `tests/android-runtime-aar`, `tests/fail-closed/apps/view-app-no-apple` | `views` |

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Only three keys are read | `grep -rnE "bakenative\?\." packages/core/src packages/core/cli packages/core/aot-check.ts` | 3 lines: `?.strictAot` (aot-check.ts:1657), `?.package` (package.ts:64), `?.views` (native-views.ts:1976) | ✅ 2026-12-12 |
| E2 | Only an explicit `false` turns strict AOT off | `pnpm exec vitest run tests/aot-check/aot-check.test.ts -t resolveStrictAot` | `1 passed` | ✅ 2026-12-12 |
| E3 | `views` picks the implementation directory | `pnpm exec vitest run packages/core/native-views.test.ts -t "catalog, used views"` | `1 passed` | ✅ 2026-12-12 |
| E4 | The package fields and their defaults | [src/package.ts:60](../../../packages/core/src/package.ts) | reads the 10 fields above; `version: p.version ?? json.version ?? '0.0.0'` | ✅ 2026-12-12 |
| E5 | `packageConfig` is not public | `grep -c packageConfig packages/core/src/index.ts packages/core/index.js` | `0` for both | ✅ 2026-12-12 |
| E6 | Five directories set `"bakenative"` | `grep -l '"bakenative"' examples/*/package.json tests/*/package.json tests/*/apps/*/package.json` | the 5 directories in the table above | ✅ 2026-12-12 |

## Not doing

- Field-by-field docs of `package`: see `docs/content/docs/guides/packaging.mdx` and the JSDoc in `src/package.ts`.
