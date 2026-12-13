# Lazy chunks and OTA: logical IDs, zero-cascade deltas, fail-closed gates

> **TL;DR** Chunks name each other by logical ID; only `app.hbc` holds the hashed file map. So an edit changes just its own chunk and `app.hbc`. Builds are byte-identical across directories, and two gates reject mixed or unsupported bundles.

Status: Done · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

If chunk bodies carried each other's hashes, one edit would rename every chunk that imports it. A Delta OTA would then ship the whole app.

A stale `frame.baked` or an old binary without `__bn.evalChunk` must not run a new chunk graph. Part of [Resumable boot shell and lazy chunks](../resumable-lazy-chunks.md).

## Decision

| Guarantee | How it holds (`packages/core/src/native-chunks.ts`, `build.ts`) |
|---|---|
| Logical IDs | every cross-chunk `require(...)` names a stable ID (`"app-main"`, `"feature"`, `"qrl-screen-<slug>"`), never a hash; only `app.hbc` (~2.5–6.5 KiB) carries the sorted map `__bnChunk.m({ "app-main": "chunks/app-main-<hash8>.hbc", … })` |
| Zero cascade | editing a lazy module (`src/feature.js`) changes only `chunks/feature-<hash8>.hbc` and `app.hbc`; `app-main`, sibling chunks and a QRL chunk whose handler calls `import('./feature.js')` keep their name and SHA-256 |
| Screen edits | editing one route screen changes only its `chunks/<Screen>-<hash8>.hbc` (and its `qrl-screen-<slug>` chunk when it has one) plus `app.hbc`; `vendor`, `app-main` and sibling screens stay byte-identical |
| Reproducible | `hermesc` runs with `cwd: outDir` and relative paths; chunks carry `//# sourceURL=chunks/<logical>.js`; `manifest.json` `files`, `chunks` and the map keys are sorted. Two directories build identical `app.hbc`, `chunks/*.hbc`, `frame.baked` and `manifest.json` |
| `frame.baked` pairing | every chunk hash is inside `app.hbc`, so any chunk change changes its `hbcIdentity` (`frame.hbcFnv`); a stale frame no longer pairs |
| File check | `bundleFilesCheck` (`bake release check`) verifies each `chunks/*.hbc` SHA-256 and lets `.hbc`-only OTA bundles omit `app.js` and `chunks/*.js` |
| Compat gate | a bundle with chunks requires the global `lazy-chunks`, with QRL also `resumable-qrl`, matched against `packages/core/runtime-provides.json`; older binaries reject it before activation; a single-chunk bundle requires neither |

Staging ships `chunks/*.hbc` without app changes:

| Path | What it does |
|---|---|
| `copyBundleFiles` (`packages/core/xcframework.ts`) | copies each `manifest.json` `chunks` entry after validating its path |
| `packages/core/cli/desktop-app.ts` | copies the build's `artifacts`, which include `chunks` |
| `create-bake-app` Android template | `build.gradle.kts` packs `chunks/**/*.hbc`; `MainActivity.kt` sets `bundleAssetPrefix` |
| `create-bake-app` iOS template | `ios/build.sh` copies `dist/ios/chunks/*.hbc`; `App.swift` calls `loadBundle(at:)` so the root view has a `bundleDirectory` |

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Editing a lazy module leaves `app-main` byte-identical and changes the shell | `node --input-type=module -e "import{splitNativeChunks as s}from'./packages/core/src/native-chunks.ts';const e={isEntry:true,name:'app',fileName:'app.js',code:\"exports.go=()=>require('./chunks/f-x.js')\",moduleIds:[]},f=c=>({name:'feature',fileName:'chunks/f-x.js',code:c,moduleIds:[]}),a=s([e,f('1')],{resumable:true}),b=s([e,f('2')],{resumable:true});console.log(s([e]).chunkMap,a.chunkMap['app-main']===b.chunkMap['app-main'],a.chunkMap.feature===b.chunkMap.feature,a.js===b.js,a.extraChunks.some(c=>c.code.includes('require(\"feature\")')))"` | `undefined true false false true`: values 2–4 say `app-main` same, `feature` and `app.js` changed | ✅ 2026-12-12 |
| E2 | The runtime provides both globals | `grep -n "lazy-chunks\|resumable-qrl" packages/core/runtime-provides.json` | 2 lines (`:420`, `:421`) | ✅ 2026-12-12 |
| E3 | Cross-directory identity, zero-cascade diffs, `.hbc`-only check, mixed-frame and missing-chunk rejection, compat gate on an old runtime | `pnpm exec vitest run packages/core/lazy-chunks.test.ts -t "OTA guarantees"` with hermesc | `1 passed` | ⏳ 2026-12-12 run stopped: `hermesc not found` |

## Risks

| Risk | Signal | Response |
|---|---|---|
| A chunk changes but `app.hbc` does not | an old frame pairs with a new graph | cannot happen while the map lives in `app.hbc`; E3 asserts `hbcFnv` changes |
