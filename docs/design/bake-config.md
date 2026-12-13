# bake.config.ts takes over package.json "bakenative" in three steps

> **TL;DR** `strictAot` and `package` move from `package.json` `"bakenative"` into `bake.config.ts`, one release per step. Step 1 is done: either key in `bake.config.ts` exits 2 and names its `package.json` place.

Status: Proposed (step 1 done) · Owner: gronxb · Date: 2026-12-12 · Type: decision

## Problem

An app is configured in two files: `bake.config.ts` (15 keys, such as `targets`, `app` and `permissions`) and `package.json` `"bakenative"`.
`"bakenative"` holds `strictAot`, `package` and `views`; [package-json-today.md](bake-config/package-json-today.md) lists who reads each one.
Two places for one setting is how an app ends up built in a way nobody wrote down.

## Decision

We will move one setting per release, so each step can be reverted on its own.

| Step | `bake.config.ts` gets | State |
|---|---|---|
| 1 `targets` | `targets`; `strictAot` or `package` there is an error that names its place in `package.json` | done ([cli/config.ts:89](../../packages/core/cli/config.ts), line 323); user docs: [reference/config.mdx](../content/docs/reference/config.mdx) |
| 2 `strictAot` | `aot: { strict: boolean }` | plan |
| 3 `package` | `package: { … }` with the same fields; its paths (`modules`, `schema`) relative to the config file | plan |

A config key is never ignored without a word: an unknown key is an error too.
Step 3 gives `package` TypeScript types (`BakePackageConfig`) in place of the JSDoc list in `src/package.ts`.

Precedence for a setting that has both forms, highest first:

1. the command line (`--strict-aot`, `--no-strict-aot`; `bake dev` has only `--no-strict-aot`);
2. `bake.config.ts`;
3. `package.json` `"bakenative"` (compatibility period only);
4. the default (strict AOT on; no package).

The two files never merge. When both set the same setting, that is an error, even if the values agree.
`package` moves whole: no field-by-field mix of the two files.

The warning period, the final error and the library API are in [migration.md](bake-config/migration.md).

## Alternatives

| Option | Why not |
|---|---|
| Merge both files, `bake.config.ts` winning | a value set in two places hides how the app was built |
| Move `package` field by field | half the declaration in each file; no single place to read it |
| Move everything in one release | a step cannot be reverted alone |

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Step 1: `strictAot` in `bake.config.ts` is an error | `d=$(mktemp -d); echo "export default { strictAot: false };" > $d/bake.config.ts; node packages/core/dist/bake.js aot --root $d` | exit 2, `bake.config.ts:1:18: "strictAot" is not read from bake.config.ts yet; keep it in package.json "bakenative": { "strictAot" }` | ✅ 2026-12-12 |
| E2 | Step 1: `package` in `bake.config.ts` is an error | as E1 with `export default { package: {} };` | exit 2, `"package" is not read from bake.config.ts yet` | ✅ 2026-12-12 |
| E3 | Today's order: CLI over `package.json` over the default | `pnpm exec vitest run tests/aot-check/aot-check.test.ts -t resolveStrictAot` | `1 passed` | ✅ 2026-12-12 |
| E4 | Step 2 is not built yet | as E1 with `export default { aot: { strict: false } };` | exit 2, `unknown key "aot"` | ✅ 2026-12-12 |
| E5 | Step 3 is not built yet | `grep -rn "BakePackageConfig" packages/core/src` | no output | ✅ 2026-12-12 |

## Not doing

- `views` (`"bakenative".views`) is not in this plan; whether it moves is undecided.
- `package.json` `name` and `version` stay where they are: they are npm's fields, and the defaults of `package.name` and `package.version`.

## Risks

| Risk | Signal | Response |
|---|---|---|
| Step 1 breaks unseen: its test does not run today | `tests/bake-config/bake-config.test.ts` imports Vitest but is in the `exclude` list of `vitest.config.ts`; its `node --test` hint fails, and no tool runs it | E1 and E2, on a fresh `packages/core` build, are the only guard; run them by hand until a check runs that file |
| An app sets a value in both files | the step 2 or 3 error fires in CI | keep the `bake.config.ts` form, delete the `package.json` one |
