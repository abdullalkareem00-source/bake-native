# bake add, diff, status and remove: the app's side

> **TL;DR** `bake add` copies a module into `native/<name>/` and locks the registry's hashes in `bake-modules.json`. Every later command compares the app's files with those hashes. Proof: the add, diff and remove tests pass.

Status: Done · Owner: gronxb · Date: 2026-12-12 · Type: reference

Part of [bake-add.md](../bake-add.md). Code: `packages/core/src/bake-add.ts`, `src/registry.ts`, `cli/modules.ts`.

## Problem

An app edits its copy of a module, then wants to know what it changed and what the registry changed since.
Without a record of the exact source it took, neither question has an answer.

## Decision

```text
my-app/
  bake.config.ts       targets (and registries)
  bake-modules.json    the lock
  native/
    clipboard/         from the registry (locked)
    battery-level/     the app's own module (bake native new BatteryLevel; not locked)
    views/             native view specs (not modules; `views` and `generated` are reserved names)
```

`bake-modules.json` (format 1) has one entry per module:

| Key | Value |
|---|---|
| `registry` | the alias (`bakenative`) or the `--registry` URL; never a token |
| `module` | the spec's name (`Clipboard`); `kind: "view"` for a registry view |
| `version`, `sha256` | the item; the next merge's base must be this exact item |
| `files` | path to the registry's sha256 of that file, not the app's |

A local file whose hash differs from the lock is an edit; those locked hashes are the base of the next three-way merge.

The CLI reads an old `oct-modules.json` and renames it to `bake-modules.json` on its first successful write. <!-- bake-legacy-name -->
A dry run or a diff leaves the old file and its hashes alone. Both files at once is an error.

### bake add (`addModules`)

1. Resolve `name[@version]`. `alias/name` uses `bake.config.ts` `registries`; `--registry <url|dir>` overrides. Check the index hash, the item hash, every file hash and the `bake` range.
2. Copy the spec, docs, client code, and the implementations and tests of the configured targets.
3. Never overwrite a file that differs from the registry's copy; `--overwrite` replaces it. Adding the same version again copies missing files and keeps edits. Another version of an added module is refused, pointing to `bake upgrade`.
4. Add `dependencies` the app does not have yet.
5. Warn when a configured target has no implementation. The build fails only when that target's bundle calls the module.
6. Write the lock and print each file: `A`, `M`, `=` or `kept`, with `+added -removed`.

### bake diff, status and remove

| Command | Shows or does |
|---|---|
| `bake diff [name]` | edits against the locked version, re-fetched by its immutable path and checked against the lock's `sha256` |
| | the registry's changes from the locked version to the latest, for the app's targets |
| | files of a target added since `bake add`, and the app's own files in the folder |
| `bake diff --stat` | file list only; otherwise unified diffs. A locked version whose hash changed fails: a published version must not change in place |
| `bake status [name]` | no registry: each locked module's files against the lock's hashes |
| `bake remove name` | deletes the folder and its lock entry; edited or the app's own files need `--force` |

`bake status` labels an untouched copy with its version (`2.0.3`).
A copy with a modified, deleted or added file is `<version>+dirty.<8 hex>`, semver build metadata.
The hash covers every file in the folder (path and LF-normalized sha256) and the deleted ones.

Two different edits of one version get two labels, and the same edit gets one.
`bake diff` prints the label in its header. The OTA fingerprint records it in reasons, never in the hash.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | add copies, never overwrites edits, refuses a second version, and warns | `pnpm exec vitest run packages/core/bake-add.test.ts -t "add "` | `7 passed`, 27 skipped | ✅ 2026-12-12 |
| E2 | diff, including a published version changed in place | `pnpm exec vitest run packages/core/bake-add.test.ts -t diff` | `4 passed`, 30 skipped | ✅ 2026-12-12 |
| E3 | remove refuses edits without --force | `pnpm exec vitest run packages/core/bake-add.test.ts -t remove` | `1 passed`, 33 skipped | ✅ 2026-12-12 |
| E4 | The dirty label | `pnpm exec vitest run packages/core/fingerprint.test.ts -t "bake status: an"` | `1 passed`, 8 skipped | ✅ 2026-12-12 |
| E5 | The legacy lock rename | `packages/core/src/registry.ts:723` | `renameSync(current, join(root, LOCK_FILE))` when the old name was read | ✅ 2026-12-12 |
| E6 | `bake status` prints the labels from the CLI | `pnpm exec vitest run packages/core/fingerprint.test.ts -t "CLI: bake status"` | `1 passed`, 8 skipped | ❌ 2026-12-12: 1 failed. It runs `bake release fingerprint`, which builds `bake-css-lint` with cargo; under Git Bash `link.exe` resolved to coreutils `link` |
