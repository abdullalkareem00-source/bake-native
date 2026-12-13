# Native module specs

> **TL;DR** Each native module is one TypeScript spec, `<Name>.native.ts`. `bake` generates a Swift protocol, a Kotlin abstract class, a Rust trait, web argument checks and JS types from it. The generator is tested; the host runtimes its contracts target were removed in `297b3a75d`.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: decision

## Problem

The `definition()` DSL (`Function`, `AsyncFunction`, `Constant`, in the style of Expo Modules) made every language look like one builder.
Members were string names and closures, parameter names were repeated as strings, and async members settled a `Promise` argument by hand.
Authors want code that reads like the language they write in, from one agreed source.

## Decision

We will declare each module once, as a TypeScript spec, and generate everything else from it.

A Swift module is a class that conforms to a protocol.
A Kotlin module extends an abstract class with `suspend` functions; a Rust module implements a trait.
Registration stays generated, as in the [module registry](native-module-registry.md); context keys become initializer parameters.

| Subject | Page |
|---|---|
| Where a spec lives and what it may say | [spec-rules.md](native-module-specs/spec-rules.md) |
| Each spec type in Swift, Kotlin, Rust and the schema | [type-mapping.md](native-module-specs/type-mapping.md) |
| The generated contracts and the author's code | [contracts.md](native-module-specs/contracts.md) |
| Threads and errors | [threads-and-errors.md](native-module-specs/threads-and-errors.md) |
| Dependencies, registration, a missing module | [registration.md](native-module-specs/registration.md) |
| Generated files, registry folders, fail-closed builds | [app-layout.md](native-module-specs/app-layout.md) |
| Events (`onX(listener)`) | [events.md](native-module-specs/events.md) |

Where it stands on 2026-12-12:

| Part | State | Evidence |
|---|---|---|
| Spec parser and generator | implemented | `packages/core/src/native-specs.ts`, `packages/core/native-specs.test.ts` |
| `bake native gen`, `types`, `new`, `link`; `bake build` | implemented | `packages/core/cli/native.ts:47-142`; `bake build` links through `linkModules` (`packages/core/src/build.ts:2410`) |
| Web glue: argument checks with the hosts' codes | implemented, tested | `packages/core/native-args.js`, `packages/core/native-scenarios.test.ts` |
| Runtime the contracts conform to (`BakeNativeModule`, `BakeNativeSpecModule`, `bake_runtime::modules`) | removed with the v1 engine in `297b3a75d`; no definition in the repo | E4 |
| Hosts today | register a module by name with a handler. No host has the `modules` registry that takes `BakeNativeBundleModules` (`tests/android-runtime-aar` still calls one), and none checks `requires.nativeModules` at boot | E5 |
| Checked-in glue of built-ins and goldens | stale: its output folders are gone, and `tools/check.ts` no longer runs the check | E3 |

The sub-pages describe the generated contracts and what a runtime for them does: the target, not today's hosts.
Today an author writes the spec, then implements its members in a host handler.
That is `registerModule`, `registerAsyncModule` or `registerModuleConstants` on `BakeNativeRootView` (Swift and Kotlin), as `examples/ios-brownfield/App/EmbeddedDemos.swift:159` does for `OrderScreen`.

## Alternatives

| Option | Why not |
|---|---|
| Keep the `definition()` DSL | the builder shape above; nothing is idiomatic in any language |
| Expo Modules | same registry, per-runtime modules and error codes, but a DSL and reflection; here the contract is a language type and registration is generated |
| Nitro Modules as is | `HybridObject` instances live under the JS GC; that needs JSI host objects in the core and a weak-reference story per host |

Like Nitro, a TypeScript spec is the source and each language gets a contract (`HybridXSpec` there, `<Name>Spec` here).
`Promise` maps to `async` and `suspend`, and the glue does conversion and thread hops.

| Unlike Nitro | Why |
|---|---|
| A module is one object per root, made before the bundle runs | JS owns no native memory, there is no `dispose`, and a boot check could see every module (none runs today) |
| Async members run off the JS thread by default | bake settles the promise; an implementation never sees a promise object |
| No `ios: 'swift'` platform map | every module is built for every host in one task, spec first |

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | The parser and the generated contracts match the rules on these pages | `pnpm exec vitest run packages/core/native-specs.test.ts` | `9 passed` (the schema test leaves out view specs, which extend `NativeView`) | ✅ 2026-12-12 |
| E2 | The web rejects bad calls as the hosts did | `pnpm exec vitest run packages/core/native-scenarios.test.ts` | `2 passed` | ✅ 2026-12-12 |
| E3 | Checked-in glue is current | `node tools/native-specs.ts --check` | exit 0 | ❌ 2026-12-12: exit 1, 24 files stale or missing (`native/apple/Runtime/generated`, `native/modules/*`, `native/rust/crates/bake-runtime/tests` ...) |
| E4 | No host runtime defines the contracts' base types | `git grep -n -e "class BakeNativeModuleError" -e "protocol BakeNativeModule " -e "abstract class BakeNativeSpecModule" -e "struct ModuleError" -e "enum BakeNativeGenerated" -e "object BakeNativeGenerated" -- . ":!docs"` | no match, exit 1 | ✅ 2026-12-12 |
| E5 | Hosts register modules by name, with sync, async and constant forms | `native/uikit/Sources/BakeNativeRootView.swift:997`, `native/android/bakenative/src/main/kotlin/com/bakenative/BakeNativeRootView.kt:875` | `registerModule(_ name: String, handler:` and `fun registerModule(name: String, handler:`; `registerAsyncModule` and `registerModuleConstants` follow | ✅ 2026-12-12 |
| E6 | Every page of this set passes the gate | `node tools/doc-page.ts docs/design/native-module-specs.md docs/design/native-module-specs/*.md` | exit 0 | ✅ 2026-12-12 |

## Not doing

- Callbacks other than event listeners, `ArrayBuffer`, and returning native instances: not in v1.
- Native views: their specs are `<Name>.native.ts` that extend `NativeView` (or the older `.view.json`), in [native-views.md](native-views.md).

## Risks

| Risk | Signal | Response |
|---|---|---|
| Generated Swift, Kotlin and Rust compile against nothing in this repo | E3 and E4 | bring a module runtime back to the hosts, or move these pages to the `registerModule` API |
