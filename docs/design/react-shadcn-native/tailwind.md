# Tailwind v4 on native

> **TL;DR** For a native target `bake build` lowers the stylesheet the app's PostCSS produced to what the native engine reads, then runs the CSS checks. A stylesheet with nothing to lower passes through byte for byte; `css.webOnly` names generated CSS a target may leave out.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: explanation

Part of [React shadcn/ui on native](../react-shadcn-native.md).

## Problem

Tailwind v4 writes cascade layers, registered properties, feature queries and CSS Color 4 functions.
The native CSS engine reads none of them, and BakeNative's control baseline used to override Tailwind's utilities in the browser.

## Decision

Web builds are unchanged. For a native target, `lowerCss` (`packages/core/src/css-lower.ts`) rewrites the bundle:

| Tailwind writes | Lowering |
|---|---|
| `@layer` | unwrapped in layer order; each later layer gets one more `:not(#_)`, so it wins over an earlier one at any specificity, as in the cascade |
| `@property --tw-*` | the initial values in one `*, ::before, ::after, ::backdrop` rule |
| `oklch()`, `oklab()`, `lab()`, `lch()` | `rgb()` |
| `color-mix()` | computed; with a theme token as an operand, a derived token (`--bake-mix-N`) next to each declaration of that token |
| `@supports` | answered by the engine's own checks: the block is kept or removed |

Each step keeps the computed values Chromium gets. Anything still unsupported is a build error at its place in the app's stylesheet.
For CSS a build step generates, the error names the class that generates it.

### `css.webOnly`

Generated CSS holds rules an app never asked for (Tailwind's preflight, a utility's fallback).
`css.webOnly` in `bake.config.ts` lists what native targets may leave out: properties, `property: value` declarations, pseudo-classes, pseudo-elements and at-rules.
A target drops an entry only where its own check rejects it, and the build prints what each target left out.

An entry is a deliberate difference from the web, so it belongs to styles that draw nothing on the screens the app ships.
`examples/react-shadcn` lists 12 entries, the cap (`MAX_SHADCN_WEB_ONLY`) in `tests/parity/shadcn-burndown.test.ts`: a new one fails that test.

### The control baseline

BakeNative's control stylesheet gives buttons and fields the same look on every target. Unlayered, it overrode every cascade layer, so Tailwind's utilities lost in the browser.

When the app's stylesheet uses cascade layers, the baseline is the first layer (`bake-controls`) on every target. An app without layers is unchanged.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Layers become `:not(#_)` boosts in layer order | `node --input-type=module -e "import {createRequire} from 'node:module';const p=createRequire(process.cwd()+'/examples/react-shadcn/package.json')('postcss');const {lowerCss}=await import('./packages/core/src/css-lower.ts');console.log(lowerCss(p,'@layer base,utilities;@layer utilities{.p{padding:1px}}@layer base{div{padding:0}}').css)"` | `.p:not(#_#_){padding:1px}div:not(#_){padding:0}` | ✅ 2026-12-12 |
| E2 | Nothing to lower returns the input as is | `node --input-type=module -e "import {createRequire} from 'node:module';const p=createRequire(process.cwd()+'/examples/react-shadcn/package.json')('postcss');const {lowerCss}=await import('./packages/core/src/css-lower.ts');console.log(JSON.stringify(lowerCss(p,'.a{color:red}')))"` | `{"css":".a{color:red}","lowered":false}` | ✅ 2026-12-12 |
| E3 | `oklch()` and `color-mix()` over a token are computed | `node --input-type=module -e "import {createRequire} from 'node:module';const p=createRequire(process.cwd()+'/examples/react-shadcn/package.json')('postcss');const {lowerCss}=await import('./packages/core/src/css-lower.ts');console.log(lowerCss(p,':root{--p:oklch(0.2 0 0)}.a{color:oklch(0.5 0.1 200);background:color-mix(in oklab,var(--p) 50%,transparent)}').css)"` | `color:rgb(0, 116, 122)`, and `--bake-mix-1:rgba(22, 22, 22, 0.5)` beside `--p` | ✅ 2026-12-12 |
| E4 | The baseline leaves its layer when the app has none | `packages/core/src/css-lower.ts:737` | `settleBaselineLayer` unwraps it unless `layersIn` finds another layer | ✅ 2026-12-12 |
| E5 | The example's `css.webOnly` stays capped | `pnpm exec vitest run tests/parity/shadcn-burndown.test.ts` | `3 passed` | ✅ 2026-12-12 |
