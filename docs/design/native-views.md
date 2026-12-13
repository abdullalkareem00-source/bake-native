# Native views from one spec

> **TL;DR** A platform view is declared once in a `<Name>.native.ts` spec. `bake native view gen` generates its component, web element and host bases; `bake build` checks and signs each used view. Native hosts do not run the generated code yet.

Status: Accepted, partly built · Owner: gronxb · Date: 2026-12-12 · Type: decision

## Problem

An app that needs a platform view (a video player, a map, a payment button) needs typed props, events and commands on five targets.
Hand-written glue per target drifts, and a bundle can ship a view its host never registered.
The original design also promised no JSON and no lookup by name between JS and the view; today's hosts break that promise.

## Decision

We will declare each view once and generate everything else from it. The pages below hold the detail.

| Page | Subject |
|---|---|
| [spec.md](native-views/spec.md) | The spec: keys, types, slots, size, tag, validation, signature, the TypeScript form |
| [generated-files.md](native-views/generated-files.md) | `bake native view gen` and each file it writes |
| [runtime.md](native-views/runtime.md) | What runs on each host today, and what the design contract was |
| [bindings.md](native-views/bindings.md) | Swift ⇄ C++ interop, SwiftPM targets, kolibri, the former Windows host |
| [app-views.md](native-views/app-views.md) | App-declared views, `bake build`, manifests and compat |

What is live today, per layer:

| Layer | Today | Evidence |
|---|---|---|
| Spec, validation, signature | live | `packages/core/src/native-views.ts`, `native-view-ts.ts` |
| Generator and `--check` | live | `packages/core/cli/native.ts:102-111` |
| Web (custom elements) | live | first-party: hand-written `packages/core/views/*.web.js`; app views: generated `<Name>ElementBase.js` |
| Build checks, `requires.views`, compat | live | `build.ts:1252-1257`, `compat.ts:365-378` |
| Native hosts | CustomView type id, JSON payload, JSON command arguments, hand-written command switch | [runtime.md](native-views/runtime.md) |
| `<video>` | iOS `AVPlayerLayer`, Android `VideoView`; macOS and Windows lay out the box only, yet the build accepts it there | `BakeViews.swift:5595`, `BakeViews.kt:4198`, `native-support.json` `views.Video.targets` |

For a new view on iOS or Android today, use `defineCustomView` with `BakeNativeCustomViewRegistry` (guide: `docs/content/docs/modules/views.mdx`; [runtime.md](native-views/runtime.md)). A spec'd view renders an empty box there.

`Video` is the player behind the built-in `<video>`: its spec has `@element video`, so no JS component is generated.
The core (`bake-core`, `Tag::Video`) sizes the box at 300 × 150 by default (`layout.rs:1387`). Guide: `docs/content/docs/guides/video.mdx`.

### The twelve design questions

| # | Question | Answer, checked against the repo |
|---|---|---|
| 1 | Spec format | `<Name>.native.ts`; `<Name>.view.json` is still read. Both give `format: 1`, `kind: "view"`. Module specs use `.native.ts` too (`native/specs/`) |
| 2 | Where app views live | `native/views/<Name>.native.ts`; first-party views in `packages/core/views/` |
| 3 | `firstFrame` opt-in | none: the spec has no such key (`native-views.ts:311-330`) |
| 4 | Width-dependent height | later (`size: "css"` plus `reports` only) |
| 5 | Prop transport | designed: typed values by slot. Today: a JSON payload string on native ([runtime.md](native-views/runtime.md)) |
| 6 | High-rate events | `throttleMs` per event (Video `onTimeUpdate`: 250 ms). Applied only by the generated web base today; the iOS and Android players fire `timeupdate` on their own 250 ms timer |
| 7 | Windows embedding | child HWND was built, then removed with `bake-host-windows` |
| 8 | Android player | `MediaPlayer` through `android.widget.VideoView`; no ExoPlayer |
| 9 | Recycling in virtual lists | later |
| 10 | View snapshot API | later |
| 11 | Ancestor transform, clip, opacity | later (masked in parity) |
| 12 | Gesture arbitration | partial: the spec's `interactive` flag reaches the generated bases; no host reads it yet |

## Alternatives

| Option | Status and cost |
|---|---|
| Spec → generated typed bases in each host (this design) | generated and signed, but no host consumes the bases |
| `defineCustomView` / `CustomView` by hand (`packages/react/components.js:312`, `packages/octane/rn-components.tsrx:435`) | what every native host runs: JSON props, events and command arguments; commands hand-written per host |
| Spec → generated code for the CustomView path | not built; the shortest way to make spec'd views appear on iOS and Android |

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Spec, generator and TypeScript form hold their rules | `pnpm exec vitest run packages/core/native-views.test.ts packages/core/native-view-ts.test.ts` | `24 passed` | ✅ 2026-12-12 |
| E2 | Video's checked-in generated files match its spec | `pnpm exec bake native view gen --check packages/core/views/Video.native.ts` | exit 0 (MapView, never generated, exits 2) | ✅ 2026-12-12 |
| E3 | App views register and link | `pnpm exec vitest run packages/core/native-link.test.ts -t "view"` | `5 passed` | ✅ 2026-12-12 |
| E4 | No host defines the runtime types the generated bases extend | `git grep -n -e "class BakeNativeNativeView" -e "BakeNativeNativeViewType" -- native` | no output, exit 1 | ✅ 2026-12-12 |
| E5 | Native commands go through hand-written switches | `git grep -n -e "func invokeViewCommand(" -e "fun invokeViewCommand(" -- native` | 2 hits: `BakeUIKitHost.swift:1598`, `BakeViewHost.kt:1347` | ✅ 2026-12-12 |
| E6 | The desktop host has no player for `<video>`, a target the build accepts | `git grep -n -e AVPlayer -e MediaPlayer -e IMFMediaEngine -- native/rust/crates/bake-host-gpui` | no output, exit 1 | ✅ 2026-12-12 |

## Not doing

- Later: SwiftUI host and `@bake-native/octane/ui` on this mechanism, records, arrays and `unknown` as values, per-prop records.
- Later: width-dependent measuring, a session-clock API, recycling, snapshots, transform and clip propagation, XAML islands or DirectComposition.
- The per-call cost tables and the module-path audit of the first draft: the paths they measured (`bake-runtime`, `aux` JSON) are gone.

## Risks

| Risk | Signal | Response |
|---|---|---|
| Generated host code rots unseen | E4 stays empty while specs change | wire one host to the generated bases, or stop generating them |
| `<video>` on macOS or Windows builds but never plays | E6 stays empty while `views.Video.targets` lists `mac` and `windows` | drop those targets so the build fails closed, or add a player to `bake-host-gpui` |
| A spec'd view renders as an empty box on native | a `bake-<name>` node dumps as role `box`, not `nativeView` | see [runtime.md](native-views/runtime.md), Risks |
