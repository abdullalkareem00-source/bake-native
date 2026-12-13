# Events in native module specs

> **TL;DR** A member `on<Something>(listener): Unsubscribe` is an event. JS counts its listeners: the first starts the native source once, the last unsubscribe stops it. Native code gets an `emit` function and returns a subscription; it never holds a JS function.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

Modules push values to JS: a battery level, a lifecycle change, an audio position.
A callback parameter would let native code hold JS functions, and each listener would start its own native source.
Part of [Native module specs](../native-module-specs.md).

No host runtime runs these contracts today; the main page says what hosts run instead.

## Decision

```ts
import type { Int, NativeModule, Unsubscribe } from '@bake-native/core';
export interface Battery extends NativeModule {
  /** Each change of the level. */
  onLevel(listener: (percent: Int) => void): Unsubscribe;
}
```

A member named `on<Something>` that takes one listener and returns `Unsubscribe` (or `() => void`) is an event.
The listener takes one value or none, and returns `void`.

Its schema kind is `event`, and `returns` is the value's type.
No other member may take a function, and no event may be named otherwise.

| Side | What it gets |
|---|---|
| JS | `native.Battery.onLevel(listener)` returns its unsubscribe; values arrive as the host event `Battery.onLevel` (`host.on`) |
| Swift | `func onLevel(emit: @escaping @Sendable (Int) -> Void) throws -> BakeNativeSubscription` |
| Kotlin | `fun onLevel(emit: (Long) -> Unit): BakeNativeSubscription` |
| Rust | `fn on_level(&self, emit: Box<dyn Fn(i64) + Send + Sync>) -> Result<Subscription, ModuleError>`; the glue wraps an `EventSink` |
| Web (`.web.ts`) | `onLevel(emit)` returns its unsubscribe |

`@bake-native/core` counts the listeners of each event, so the native side subscribes once however many listeners there are.
On a host it calls the installed member as a switch: `native.M.onX(true)` for the first listener, `native.M.onX(false)` after the last.
On the web it calls the `.web.ts` member with an `emit` and keeps the unsubscribe it returns.

`emit` may be called from any thread.
JS cancels the subscription once, after the last listener goes; cancelling it when the root closes is the host runtime's job.

Linking's incoming URLs stay the host event `url`, not `Linking.onUrl`.
Hosts deliver them from their own plumbing: Apple `BakeNativeRootView`, and on Android the app's Activity forwarding `onNewIntent`.
The router subscribes before the first commit.

Moving to `Linking.onUrl` changes the router and every host's Linking together, so it lands as one change built and run on each host.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Events reach the schema, every contract and the d.ts | `pnpm exec vitest run packages/core/native-specs.test.ts -t "events: onX"` | `1 passed` | ✅ 2026-12-12 |
| E2 | A listener anywhere else, or a wrong event shape, is refused | `pnpm exec vitest run packages/core/native-specs.test.ts -t "what a spec cannot say"` | `1 passed` (asserts `a member that takes a listener is an event`) | ✅ 2026-12-12 |
| E3 | The first listener starts the source, the last stops it | `packages/core/native.js:138-157` | `if (state.count === 0)` starts; `if (--state.count === 0)` stops | ✅ 2026-12-12 |
| E4 | A host source is a true/false switch | `packages/core/native.js:166-170` | `mod[key](true)` and `() => mod[key](false)` | ✅ 2026-12-12 |
| E5 | Linking's URLs are the host event `url` | `registry/modules/linking/Linking.native.ts:12`, `native/uikit/Sources/BakeNativeRootView.swift:853` | `host event url on every host`; `sendEvent("url", payload: urlString)` | ✅ 2026-12-12 |
