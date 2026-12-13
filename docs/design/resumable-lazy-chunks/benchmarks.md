# Resumable boot benchmarks: dead-zone 26–54 ms → 3.3–4.6 ms

> **TL;DR** In headless Hermes, `--resumable` cut boot `app.hbc` by 99.4–99.8% and JS Ready to 3.3–4.6 ms. Octane QRL UI taps took 0.10–0.11 ms without `app-main`; React with a 50 ms idle pre-wake took 0.165 ms.

Status: Done · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

The dead-zone is JS Ready: Hermes init plus evaluating the boot bundle, between Frame 0 and a working tap. We need numbers for each strategy to choose defaults. Part of [Resumable boot shell and lazy chunks](../resumable-lazy-chunks.md).

## Decision

We measure with `benchmarks/lazy-chunks-bench.ts`: cold OS processes on `bake_headless` with real Hermes, Rolldown and `.baked`. One run measures all 14 arms; the defaults are `--runs 15 --warmup 2`.

`pnpm bench:resumability` adds `--merge-latest`, which writes the medians into `benchmarks/results/latest.json` (`resumability`). The checked-in run is dated 2026-12-12; traces and the iPhone 12 table are in [results](../../../benchmarks/results/README.md#e-resumability--boot-shell--on-demand-qrl-chunk-loading).

```bash
cargo build --manifest-path native/rust/Cargo.toml --release -p bake-jsi --bin bake_headless
pnpm bench:resumability
```

Heavy-feature app (a counter plus 3 heavy modules), medians. Every arm adopted with 0 new views and verified the post-tap UI.

| Arm | Boot `app.hbc` | Chunks boot → tap | Loaded by tap | Frame 0 | Hermes init | Boot eval | JS Ready | First tap |
|---|--:|:-:|--:|--:|--:|--:|--:|--:|
| `octane-eager` | 607.9 KiB | 0 → 0 | 607.9 KiB | 0.729 ms | 7.276 ms | 43.7 ms | 53.33 ms | 0.205 ms |
| `octane-lazy` | 416.2 KiB | 0 → 1 | 501.8 KiB | 0.658 ms | 3.443 ms | 4.054 ms | 7.492 ms | 7.289 ms |
| `octane-resumable` (heavy tap) | 3.8 KiB | 0 → 2 | 91.9 KiB | 0.641 ms | 3.304 ms | 0.01 ms | 3.314 ms | 6.931 ms |
| `octane-resumable-ui-tap` (QRL) | 3.8 KiB | 0 → 1 | 6.3 KiB | 0.722 ms | 4.432 ms | 0.016 ms | 4.451 ms | 0.111 ms |
| `react-eager` | 637.7 KiB | 0 → 0 | 637.7 KiB | 0.744 ms | 3.67 ms | 22.587 ms | 26.49 ms | 0.157 ms |
| `react-lazy` | 446.0 KiB | 0 → 1 | 531.5 KiB | 0.754 ms | 3.792 ms | 6.226 ms | 9.895 ms | 7.702 ms |
| `react-resumable` (heavy tap) | 2.5 KiB | 0 → 3 | 534.4 KiB | 0.754 ms | 3.763 ms | 0.012 ms | 3.774 ms | 12.657 ms |
| `react-resumable-ui-tap` (cold) | 2.5 KiB | 0 → 2 | 448.8 KiB | 0.732 ms | 3.573 ms | 0.012 ms | 3.585 ms | 6.012 ms |
| `react-resumable-idle-ui-tap` (idle 50 ms) | 2.8 KiB | 0 → 2 | 449.1 KiB | 0.874 ms | 4.58 ms | 0.014 ms | 4.593 ms | 0.165 ms |

Twenty screens (historical run before the move to `createRouter`, route split, `vendor`, per-screen QRL), 1,200 records per screen, ~2 MiB of JS:

| Arm | Boot `app.hbc` | Chunks boot → tap | Loaded by tap | Boot eval | JS Ready | Idle `wake()` | First tap | 1-screen edit delta |
|---|--:|:-:|--:|--:|--:|--:|--:|--:|
| `octane-20screen-monolithic` | 1,934.3 KiB | 0 → 0 | 1,934.3 KiB | 36.024 ms | 39.695 ms | — | 0.163 ms | 1,934.3 KiB |
| `octane-20screen-resumable-idle` | 6.5 KiB | 0 → 3 | 548.1 KiB | 0.028 ms | 3.554 ms | 6.846 ms | 0.154 ms | 94.3 KiB |
| `octane-20screen-resumable-qrl` | 6.1 KiB | 0 → 1 | 7.1 KiB | 0.027 ms | 3.486 ms | 0 (none) | 0.101 ms | 93.8 KiB |
| `react-20screen-monolithic` | 1,986.1 KiB | 0 → 0 | 1,986.1 KiB | 36.415 ms | 39.889 ms | — | 0.123 ms | 1,986.1 KiB |
| `react-20screen-resumable-idle` | 3.5 KiB | 0 → 4 | 593.2 KiB | 0.021 ms | 3.547 ms | 6.489 ms | 0.13 ms | 91.3 KiB |

What the numbers say:

1. Boot `app.hbc` drops 99.4–99.8%, from 607.9–1,986.1 KiB to 2.5–6.5 KiB.
   Boot eval drops from 22.6–43.7 ms to 0.010–0.028 ms.
2. JS Ready falls to the Hermes init floor: 3.3–4.6 ms.
   Eager builds took 26.5–53.3 ms; monolithic 20-screen builds 39.7–39.9 ms.
3. Octane QRL loads 6.3–7.1 KiB on the first tap, never `app-main`, and answers in 0.10–0.11 ms.
4. A 50 ms idle pre-wake keeps standard React semantics and cuts the first UI tap ~36× (6.012 → 0.165 ms). A tap inside the 50 ms cancels the timer.
5. A one-screen edit ships 91–94 KiB instead of the whole ~1.9 MiB bundle.
6. iPhone 12, 20 screens, traced: first successful interaction 76.51 ms (Octane QRL) and 77.65 ms (React).
   All pre-Hermes taps were queued (100%).
7. Not measured: low-end Android (e.g. Galaxy A18) is estimated 3–6× slower at cold start. The estimate is a dead-zone of ~90–500+ ms shrinking toward ~15–30 ms of VM init.

The first run (Apple Silicon, storefront arms at `--runs 25 --warmup 3`) is in `git show b5994bc77:docs/design/resumable-lazy-chunks.md`. It had JS Ready 35.4–38.7 ms eager and 1.7–2.7 ms resumable. It also had QRL UI taps of 0.167 ms and a React idle tap of 0.126 ms against 7.134 ms cold.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | The tables are the checked-in medians | `node -e "for(const a of require('./benchmarks/results/latest.json').resumability.arms)console.log(a.id,a.median.jsReadyMs,a.median.interactionMs)"` | 14 lines; e.g. `octane-eager 53.33 0.205`, `octane-20screen-resumable-qrl 3.486 0.101` | ✅ 2026-12-12 |
| E2 | One run covers all 14 arms | `benchmarks/lazy-chunks-bench.ts:860-875` | 9 `measureArm` and 5 `measureLargeMultiScreenArm` calls | ✅ 2026-12-12 read |
| E3 | The numbers reproduce | `node benchmarks/lazy-chunks-bench.ts` after the cargo build above | JS Ready of every resumable arm under 5 ms; every arm adopts with 0 new views | ⏳ needs a release cargo build |

## Risks

| Risk | Signal | Response |
|---|---|---|
| Numbers drift as the runtime changes | `pnpm bench:resumability` changes `latest.json` | update these tables from the new medians in the same change |
