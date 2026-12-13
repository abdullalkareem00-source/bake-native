# bake upgrade: a three-way merge against the locked version

> **TL;DR** `bake upgrade` merges each file with the locked version as base, the app's file as ours and the new version as theirs. A real conflict leaves git-style markers, exits 1, and the build refuses to run until they are resolved.

Status: Done · Owner: gronxb · Date: 2026-12-12 · Type: reference

Part of [bake-add.md](../bake-add.md). Code: `packages/core/src/bake-add.ts` `upgradeModules`, `src/merge.ts`.

## Problem

An app edits its module files, and the registry publishes a fix later.
A plain copy would wipe the edits; a two-way diff cannot tell whose change a line is.

## Decision

For each file: base = the locked version, ours = the app's file, theirs = the new version.

| Case | Result |
|---|---|
| only the registry changed it | take the registry's |
| only the app changed it | keep the app's |
| both made the same change | take it once |
| both changed the same region differently | conflict markers, below |
| new in the registry | add it; if the app already has a different file there, merge with an empty base |
| removed in the registry | delete it if the app did not edit it, else keep it as the app's own file |
| a locked file deleted in the app | refuse: restore it (`bake add <name> --overwrite`) or `bake remove` the module first |

```text
<<<<<<< local (native/<name>)
||||||| <name>@<base>
=======
>>>>>>> <name>@<new>
```

The lock moves to the new version even when there are conflicts. The command exits 1.
The build refuses any module file that still has markers, so nothing builds until they are resolved.

| Flag | Effect |
|---|---|
| `--dry-run` | prints the plan, writes nothing |
| `--to <version>` | a version other than the latest; an older one than the lock is refused (`bake add name@version --overwrite` replaces instead) |

The new version's `bake` range must hold for the running core, as in `bake add`.

The merge (`merge.ts`) pairs lines through their longest common subsequence.
It takes the common head and tail first, then a table over the middle, which module files keep small.
Stable lines are base lines both sides keep; the regions between them merge as in the table.

Lines compare with CRLF read as LF, and the output uses LF.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Clean merge, conflict markers, exit 1, dropped files, in-place change | `pnpm exec vitest run packages/core/bake-add.test.ts -t upgrade` | `7 passed`, 27 skipped | ✅ 2026-12-12 |
| E2 | One-sided, identical and conflicting changes | `pnpm exec vitest run packages/core/bake-add.test.ts -t merge3` | `1 passed`, 33 skipped | ✅ 2026-12-12 |
| E3 | A legacy lock merges against the immutable release and keeps edits | `pnpm exec vitest run packages/core/bake-add.test.ts -t "legacy lock"` | `1 passed`, 33 skipped | ✅ 2026-12-12 |
| E4 | The ours label | `packages/core/src/bake-add.ts:539` | `` ours: `local (${MODULES_DIR}/${n})` `` | ✅ 2026-12-12 |
