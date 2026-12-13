# How a View ref write meets styles, the web and lists

> **TL;DR** A ref write and the view's `style` write one property, and the later one wins, as with `element.style` on the web. Native stores the written value as the node's computed value, so hit testing and inspect see it.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

A `View` with a ref has two writers of its transform and opacity: its `style` and its ref ([view-ref.md](../view-ref.md)).
A reader needs to know which value shows, what happens on unmount, and where native and the web differ.

## Decision

We will treat the ref like `element.style`: the later write wins, per property.

| Case | Native result | Source |
|---|---|---|
| A render that keeps the declared `transform` and `opacity` values | nothing changes; the written values stay | `native/rust/crates/bake-core/src/doc.rs:487` |
| A commit changes the view's inline `transform` | the direct transform is cleared; the declared value shows | `doc.rs:554` |
| A commit changes the view's inline `opacity` | the direct opacity is cleared; the other property keeps its written value | `doc.rs:558` |
| A commit changes only other styles | both written values stay | `doc.rs:554`, only transform and opacity keys clear |
| The next ref write after a declared value | applies directly again, with no wait | `doc.rs:613` |
| A signal bound to the same inline transform | `__bn.tryStyleTranslate` declines on a node with a direct transform, so the binding takes the style path and the later write wins | `doc.rs:572`, `packages/core/signal/signal-driver.js:2938` |
| A CSS rule or transition on transform or opacity | the written value wins: it replaces the computed one at restyle, and a transition does not start while it is set | `native/rust/crates/bake-core/src/doc/commit.rs:345`, `commit.rs:362`, `commit.rs:384`, `commit.rs:535` |
| A running CSS animation on transform or opacity | the animation's value shows on every tick; the written value comes back when a non-fill animation ends | `native/rust/crates/bake-core/src/motion.rs:740`, `motion.rs:703`, `motion.rs:561` |
| The view is destroyed | later writes through a kept `ViewRef` are dropped silently, as on a detached web element | `packages/core/host-runtime.js:463`, `signal-driver.js:4062`, `doc.rs:614` |
| A write before the core has the node | dropped; the view shows its declared style. Declare the start value in `style` | `host-runtime.js:464`, `signal-driver.js:4062` |
| A finite coordinate a host float cannot hold (past about ±3.4e38) | the core refuses it and the write is dropped | `doc.rs:617` |

Stacking: `View` adds `isolation: isolate` when it has a ref, on every target ([packages/react/primitives.js](../../../packages/react/primitives.js), `writtenStyle` in [packages/core/view-ref.js](../../../packages/core/view-ref.js)).
The view is then a stacking context, so a descendant with a `z-index` moves and fades with it.

Web: the methods set `element.style.transform` and `element.style.opacity`. There is no direct path; a transition on the property animates to each written value, as CSS says.

Inspect and snapshots: the core stores the direct value as the node's computed transform or opacity (`doc.rs:629`, `doc.rs:652`).
Hit testing (`native/rust/crates/bake-core/src/events.rs:216`) and the layout dump (`doc.rs:3722`) read it.

Accessibility frames come from the layout frame (`a11y.rs:979`), so neither a written nor a CSS transform moves them.
The baked first frame holds declared styles: a write happens after the first render, so it is not a first-screen input.

Recycled list rows: a slot keeps its `View`, and so its `ViewRef`, while it shows another item (`packages/octane/list.tsrx:20`).
A row writes for the item it shows, in an effect keyed by the item.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | An inline transform or opacity write clears the direct value | `native/rust/crates/bake-core/src/doc.rs:554` | `direct_transform = None` under `key.is_transform()`, `direct_opacity = None` under `StyleKey::Opacity` | ✅ 2026-12-12 (read) |
| E2 | A direct value suppresses a transform transition | `native/rust/crates/bake-core/src/doc/commit.rs:535` | `if (*node).direct_transform.is_none()` guards `start_transform_transition` | ✅ 2026-12-12 (read) |
| E3 | A written React `View` carries `isolation: isolate` on native | `pnpm exec vitest run packages/react/primitives.native.test.ts -t "adds its stacking context"` | `1 passed`, 7 skipped | ✅ 2026-12-12 |
| E4 | The web ref writes inline style, one ref per element | `pnpm exec vitest run packages/core/view-ref.test.ts -t "web: the ref"` | `1 passed`, 21 skipped | ✅ 2026-12-12 |
| E5 | A write to a node the core does not have is dropped | `packages/core/signal/signal-driver.js:4062`, `packages/core/host-runtime.js:464` | `if (!h) return false;`, and `return false` under `if (!rec?.handle)` | ✅ 2026-12-12 (read) |

## Not doing

- Refusing a view and reporting `E_DIRECT_REFUSED`, `E_DIRECT_FULL` or `E_UNAVAILABLE`: those are raised only in `packages/core/view-ref-writer.js`, which the runtime no longer installs. The `ViewRef` type comment (`view-ref.d.ts:16`) still describes them.

## Risks

| Risk | Signal | Response |
|---|---|---|
| A `position: fixed` descendant of a written view is hosted outside it | it does not move with the view | put the fixed element outside the written view |
| A rule sets `transform` with `!important` | native shows the written value, the web shows the rule's | avoid `!important` on written views |
| The web animates a written value under a transition; native does not start one | the two targets move differently | no transition on a written property |
