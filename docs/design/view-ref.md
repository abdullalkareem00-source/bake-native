# View refs: setTransform and setOpacity

> **TL;DR** The `ref` of the built-in `View` is a `ViewRef`: `setTransform(x, y)`, `setTransform(transform())` and `setOpacity`. A frame loop moves or fades one native view through the core's direct calls, without a render or a batch.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

A frame loop that moves 100 balls through state renders, reconciles and sends a batch every frame.
The web lets such a loop write `element.style.transform` instead; a native app needs the same short path.
How the ref behaves next to declared styles, on the web and in a list: [semantics.md](view-ref/semantics.md).

## Decision

We give `View`, and only `View`, a `ref` that holds a `ViewRef`.

```ts
import { View, transform, type ViewRef } from '@bake-native/react'; // or '@bake-native/octane'
interface ViewRef {
  setTransform(transform: Transform): void; // transform().translate(x, y).rotate(deg).scale(s)
  setTransform(x: number, y: number): void; // replaces the transform: transform().translate(x, y)
  setOpacity(opacity: number): void;        // 0 to 1
}
const ball = useRef<ViewRef>(null);
<View ref={ball} style={{ transform: 'translate(0px, 0px)' }} />
ball.current?.setTransform(x, y);
```

| Rule | Where |
|---|---|
| `@bake-native/react` and `@bake-native/octane` type the ref as the same `ViewRef` and hand out one object per host element (a `WeakMap` by element handle) | `packages/core/view-ref.d.ts:21`, `packages/core/host-runtime.js:485` |
| A ref on `Text`, `Image` or `Pressable` fails: React at render, Octane in `bake build`. The message says to wrap it in a `View` | `packages/react/primitives.contract.js:196`, `packages/core/fail-closed.ts:1978` |
| A `div` ref is the element handle, so the public API lives on `View` alone | `packages/core/host-runtime.js:612` |
| `setTransform` takes two finite numbers or a `transform()` value with finite numbers; `setOpacity` a number from 0 to 1. Anything else throws, on every target | `packages/core/view-ref.js:12`, `view-ref.js:35`, `host-runtime.js:460` |
| `bake build` bundles the runtime's ref support only when a `.setTransform` or `.setOpacity` member appears; without it the methods throw and say why | `packages/core/fail-closed.ts:736`, `packages/core/view-ref.js:45` |
| The built-in views carry the ref plumbing whether or not a ref is passed: 2.0 KB of iOS bytecode for a React bundle without a ref, measured before the table writer was removed and not since | `packages/react/primitives.js:4` |
| React's `style.transform` takes CSS text; the ref takes two numbers or a `transform()` value | `packages/react/primitives.test.ts:172` |

A native write goes from the ref to the node's handle in the core (`globalThis.__bn`):

| Write | Call | What runs after it |
|---|---|---|
| `setTransform(x, y)`, or a `transform()` of one `translate` | the view's bound setter from `__bn.bindTranslation`, made at the first such write per node handle; else `__bn.translate` | nothing, when the node is not the root, has a host view and no pending style or layout change: the core sets the host view's transform at once. Else one core `commit()` in a microtask |
| Any other transform | `__bn.transform` with the 2D matrix (`__bn.translate` if it is a pure translation) | the same rule as above |
| Opacity | `__bn.opacity` | one core `commit()` in a microtask, always |

The numeric form builds no `transform()` object per frame. The write skips the render, the reconcile and the batch.

A runtime without `__bn` (build-time baking, Node VM tests) checks the arguments and ignores the write.
Sources: `packages/core/host-runtime.js:447`, `packages/core/signal/signal-driver.js:4059`, `native/jsi/bake_jsi.cpp:731`, `native/rust/crates/bake-core/src/doc.rs:613`.

## Alternatives

| Option | Why not |
|---|---|
| A separately named `setTranslation(x, y, z)`, as in Nitro UI (`examples/bouncing-balls/nitro/App.tsx:39`) | the numbers are an overload of `setTransform` instead, so one method name covers both forms |
| Only `transform()` values, as decided before | `dab4f76e1` reversed it: the numeric overload skips the builder's allocation per frame (`.changeset/view-ref-translation.md`) |
| Refs on every primitive | a `div` ref is already the element; one writable kind keeps the rules in one place |

The earlier measurement: 2,000 writes a frame on the macOS Release host (Hermes, M4), on the old direct-table writer.

| Write | JS time for 2,000 writes |
|---|---|
| `setTransform(transform().translate(x, y))` | 0.71 to 0.73 ms |
| The same, with a single-translate fast path | 0.61 to 0.67 ms |
| A numeric `setTranslate(x, y)` prototype | 0.37 to 0.49 ms |

That gap, about 0.1 µs a view, first kept one value type. The plan was to revisit if device profiles showed the builder's allocation.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Only `View` takes a ref; a written `View` is isolated | `pnpm exec vitest run packages/react/primitives.test.ts -t "only View takes a ref"` | `1 passed`, 10 skipped | ✅ 2026-12-12 |
| E2 | Octane's build check names the fix for a ref on `Text` (code read; the fixture run builds apps) | `packages/core/fail-closed.ts:1977` | `` name === 'ref' `` gives the hint to wrap the tag in a `View` and put the ref on that `View` | ✅ 2026-12-12 (read) |
| E3 | The web ref replaces the transform on `setTransform(x, y)`; it and the shared checks throw on bad input | `pnpm exec vitest run packages/core/view-ref.test.ts -t "numeric translations\|arguments are checked"` | `2 passed`, 20 skipped | ✅ 2026-12-12 |
| E4 | A bundle without ref support throws with the reason | `pnpm exec vitest run packages/core/view-ref.test.ts -t "built without the writer"` | `1 passed`, 21 skipped | ✅ 2026-12-12 |
| E5 | The write table in `signal-driver.js`: a commit only when the core defers, always for opacity; a missing node is dropped | `node docs/design/view-ref/probe.mjs`, part 1 (a fake `__bn` that records calls) | `rotate (applied true): transform`, `rotate (applied false): transform commit`, the same for translate, `opacity: opacity commit`, `missing node: false` | ✅ 2026-12-12 |
| E6 | The native `ViewRef`: numbers and a one-`translate` value use one bound setter; bad input throws before any call | `node docs/design/view-ref/probe.mjs`, part 2 | `bindTranslation bound(3,4) bound(5.5,-6)`, then `bound(7,8)`; translate plus rotate gives `transform`; `setTransform(0, Infinity) -> RangeError`; a missing node gives `false` | ✅ 2026-12-12 |
| E7 | The old JS table writer is not installed by the runtime nor called by a native host | `git grep -n "nativeViewRefs" -- packages/core/host-runtime.js`; `git grep -c "__bakeDirectTransforms" -- native` | no match, exit 1, for both | ✅ 2026-12-12 |
| E8 | The core sets the host view once per change; the bound setter refuses an overflowing coordinate and a detached view | `cargo test -p bake-core --test core_tests`; `cargo test -p bake-jsi bound_translation_survives_handle_gc` | `core_tests.rs:548` and `hermes_tests.rs:225` pass | ⏳ needs a native build |

## Not doing

- A refusal of views whose transform a transition, an animation or a rule owns: the core no longer refuses. See [semantics.md](view-ref/semantics.md).
- A separately named translate method: see Alternatives.

## Risks

| Risk | Signal | Response |
|---|---|---|
| `view-ref-writer.js` is never imported at runtime, and `direct-table.js` is loaded through `direct-style.js` but its table is never created | most of `packages/core/view-ref.test.ts` passes, including the numeric test, while it tests code no app runs | remove them or wire them back; fix the stale comments in `packages/core/src/build-bundle.ts:780`, `view-ref.d.ts:16`, `fail-closed.ts:732`, `view-ref.js:6`, `direct-table.js:1` and `direct-style.js:9` |
| A `ViewRef` that wrote a translation keeps its node's native state alive after the view is destroyed | `hermes_tests.rs:256`: "the setter still holds the detached node" | the ref drops it at its next write (`host-runtime.js:463`) or when it is collected; do not keep refs of removed views |
| A write before the core has the node is lost | the view shows its declared style | declare the start value in `style` |
