# Moving out of package.json "bakenative": one warning release, then an error

> **TL;DR** For steps 2 and 3 of the [move plan](../bake-config.md), `package.json` alone works for one minor release with one warning per run. The next minor release fails closed. The config loader stays in the CLI.

Status: Proposed · Owner: gronxb · Date: 2026-12-12 · Type: decision

## Problem

Apps that set `strictAot` or `package` in `package.json` must keep building while the setting moves to `bake.config.ts`.
The library API reads `package.json` today and must not pull the config loader into the library entry.

## Decision

We will run each of steps 2 and 3 in two releases:

| Release | `package.json` `"bakenative"` alone | Output |
|---|---|---|
| the step's minor release | still works | one warning per run of every command that reads it, with the exact snippet to paste |
| the next minor release | an error that names the `bake.config.ts` form | fail closed, as for any unsupported input |

The warning for step 2 reads:

```text
warning: package.json "bakenative": { "strictAot": false } moves to bake.config.ts:
  export default defineConfig({ aot: { strict: false } })
```

`--json` reports carry the warning in `diagnostics`, so CI that treats warnings as errors sees it.
New apps never hit the error: `create-bake-app` already writes `bake.config.ts`.
`examples/showcase` and `examples/norrow` move in the release of each step, so the repository gates use the new form from the start.

### Library API

The config loader is part of the CLI only (`cli/config.ts`); the library entry must not bundle unconfig.

`packageConfig(root)` keeps reading `package.json`. Its second parameter today is `unavailable`, a set of module names.
It is internal: `src/index.ts` does not export it, so only its callers in `src/build.ts` and `cli/package.ts` change.

In step 3 it gains one more parameter: the `package` block the CLI loaded.
A call without the block reads `package.json` only through the warning release; the error release removes that path.

Two commands read the package declaration without loading `bake.config.ts` today: `bake package check --root` and `bake package host-check` with an app directory.
In step 3 they load the config first and pass the block down.

## Alternatives

| Option | Why not |
|---|---|
| An error in the step's own release | an app that sets the key in `package.json` stops building on upgrade, with no release to move |
| A warning that never becomes an error | the setting keeps two places, which the [move plan](../bake-config.md) removes |
| The library entry loads `bake.config.ts` itself | the library entry would bundle unconfig (E1 guards against it) |

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | No chunk the library entry reaches has the config loader | `node -e "const fs=require('fs'),p=require('path'),s=new Set(),w=f=>{if(!fs.existsSync(f))return;if(s.has(f))return;s.add(f);for(const m of fs.readFileSync(f,'utf8').matchAll(/[\"'](\.\/[^\"']+\.js)[\"']/g))w(p.join(p.dirname(f),m[1]))};w('packages/core/dist/index.js');console.log([...s].filter(f=>fs.readFileSync(f,'utf8').includes('unconfig')).length)"` | `0` (with `dist/bake.js` in place of `dist/index.js` it prints `1`); reads the built `dist/`, so build `packages/core` from the current source first. The same walk is `tests/bake-config/bake-config.test.ts:290`, excluded from the default Vitest run | ✅ 2026-12-12 |
| E2 | The loader is CLI only by design | [tsdown.config.ts:6](../../../packages/core/tsdown.config.ts) | unconfig is bundled for the CLI; `src/index.ts` imports none of it | ✅ 2026-12-12 |
| E3 | Build reports have a `diagnostics` list for the warning | [src/build.ts:179](../../../packages/core/src/build.ts) | `diagnostics: string[];` | ✅ 2026-12-12 |
| E4 | New apps start with `bake.config.ts` | `ls packages/create-bake-app/templates/base/bake.config.ts` | the file exists | ✅ 2026-12-12 |
| E5 | `packageConfig` has a second parameter already | [src/package.ts:60](../../../packages/core/src/package.ts) | `packageConfig(root: string, unavailable = new Set<string>())` | ✅ 2026-12-12 |
| E6 | Step 2 warning on `package.json` alone | `bake build` on an app with `"strictAot": false` in `package.json` | the warning above, once | ⏳ step 2 is not built |

## Not doing

- A `bake create` command: the scaffolder is the `create-bake-app` package.
- Moving `views`: it has no plan yet ([package-json-today.md](package-json-today.md)).

## Risks

| Risk | Signal | Response |
|---|---|---|
| CI with warnings as errors breaks on upgrade | the warning in `diagnostics` fails a pipeline | paste the printed snippet into `bake.config.ts` |
| The library entry starts to bundle unconfig | E1 prints more than `0` | move the import back behind `cli/` |
