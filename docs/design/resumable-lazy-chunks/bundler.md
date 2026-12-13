# Lazy chunk bundler: splitting, resumable shell, routes, Octane QRL

> **TL;DR** `bake build` splits native bundles into `app.hbc` plus content-hashed `chunks/*.hbc`, and with `--resumable` moves the app into `chunks/app-main-<hash8>.hbc` behind a dormant shell. Octane screens the extractor can prove safe get one QRL chunk that answers taps without loading the app.

Status: Done · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

One `app.hbc` makes Hermes evaluate every screen and every `import()` target before the first tap. Splitting must stay invisible to app code and must not change a single-chunk app. Part of [Resumable boot shell and lazy chunks](../resumable-lazy-chunks.md).

## Decision

**Lazy chunks** (`packages/core/src/build-bundle.ts`, `native-chunks.ts` `splitNativeChunks`, `build.ts`):

| Case | Output |
|---|---|
| Non-HMR native build | Rolldown CommonJS splitting: `entryFileNames: 'app.js'`, `chunkFileNames: 'chunks/[name]-[hash].js'` |
| One chunk, no `--resumable` | a single `app.hbc`, no `chunks/` directory (unchanged from before) |
| Several chunks | `app.js` gets the 504 B `__bnChunk` sync loader and a logical-ID map; relative `require(...)` become logical IDs ([OTA](ota.md)); each chunk is compiled by `hermesc`; `manifest.json` lists SHA-256s in `files` and `.hbc` paths in `chunks`; `res.artifacts` gains `chunks` |

**Phase 1 shell** (`--resumable`, React and Octane, needs `--bake`):

- The entry moves to `chunks/app-main-<hash8>.hbc`; `app.hbc` is a 2.5–6.5 KiB stub.
- If `__bn.hasBakedTree()` is true the stub stays dormant; otherwise, or while baking, it wakes at once.
- The first event wakes `app-main` synchronously and forwards that event in the same turn. `resize`, `visualviewport` and visibility events do not wake it.
- Idle pre-wake (`--resumable-idle <ms>` or `resumable: { idleMs }`): `setTimeout(wake, idleMs)` after boot, cleared by an earlier tap. Recommended for React: standard semantics, mount `useEffect`s run once idle, and `React.lazy` + `<Suspense>` still split.

**Route splitting** (`lazyRouteScreensPlugin`, native builds):

- A relative static import used only as `route(path, { component: Screen })` becomes `chunks/<Screen>-<hash8>.hbc`; `route(path, { lazy: () => import(...) })` splits too.
- The loader is lowered to a synchronous `require` through `__bn.evalChunk`: no `<Suspense>` flash, and it works for Frame-0 baking and `setScreenGroup` navigation.
- A Rolldown `vendor` group isolates `react`, `react-dom`, `react-reconciler`, `scheduler`, `octane` and the repo's `packages/{react,octane,core}` into `chunks/vendor-<hash8>.hbc`. It forms in React resumable builds always, else when 2+ chunks share it.
- Unvisited screens are never read or evaluated; editing one screen leaves `vendor`, `app-main` and sibling screens unchanged.

**Phase 2 Octane QRL** (`packages/cli/src/resumable.ts`, Octane only, single-screen and `createRouter` apps):

| Step | Rule |
|---|---|
| Eligible screen | exactly one component; body is `useState` with a literal initial value, local function constants, and `return universalValue(plan, …)`; the plan walks 1:1 with the `previewCommit` DFS tree and has an event binding |
| Output | one chunk per screen, `chunks/qrl-screen[-<slug>]-<hash8>.hbc` (~1 KiB): state, DOM updaters and handlers, so `.hbc` count is O(screens) and the first tap costs 1 `evalChunk` |
| Handler | extracted when it reads only its screen's state, setters and safe globals; `import()` inside it is kept, so a tap loads the QRL chunk plus the feature chunk, never `vendor`, `app-main` or a route chunk |
| Patch | the tapped key maps through `__bn.bakedNodeIndex`; updaters write `__bn.bakedNode(idx)` and `__bn.commit()` |
| Escalation | `@if`/`@switch`/`@for`, any other hook or statement, or an unextracted handler (e.g. `setScreenGroup`) → `wake()`; state carries over in `globalThis.__bnResumableState` |
| Manifest | `resumable: true`, `resumableIdleMs` when set, `resumableQrl: <extracted handler count>` |

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | A single-chunk app emits no map or chunk; a resumable split rewrites requires to logical IDs | `node --input-type=module -e "import{splitNativeChunks as s}from'./packages/core/src/native-chunks.ts';const e={isEntry:true,name:'app',fileName:'app.js',code:\"exports.go=()=>require('./chunks/f-x.js')\",moduleIds:[]},f=c=>({name:'feature',fileName:'chunks/f-x.js',code:c,moduleIds:[]}),a=s([e,f('1')],{resumable:true}),b=s([e,f('2')],{resumable:true});console.log(s([e]).chunkMap,a.chunkMap['app-main']===b.chunkMap['app-main'],a.chunkMap.feature===b.chunkMap.feature,a.js===b.js,a.extraChunks.some(c=>c.code.includes('require(\"feature\")')))"` | `undefined true false false true`; the first value (no map for one chunk) and the last (logical `require`) | ✅ 2026-12-12 |
| E2 | The `vendor` group and its share rule | `packages/core/src/build-bundle.ts:742-753` | `name: 'vendor'`, `minShareCount` `1` for React resumable, else `2` | ✅ 2026-12-12 read |
| E3 | Shells, idle wake, route split, QRL taps without `app-main`, `@if` escalation | `pnpm exec vitest run packages/core/lazy-chunks.test.ts` with hermesc and `BAKE_HEADLESS` | `9 passed` | ⏳ 2026-12-12 run stopped: `hermesc not found`, 9 failed at build |

## Risks

| Risk | Signal | Response |
|---|---|---|
| The extractor accepts a handler with an outside dependency | a QRL tap throws or shows a wrong value | it rejects any free name not in its safe-global list; add a failing case to `lazy-chunks.test.ts` |
