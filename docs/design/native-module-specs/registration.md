# Dependencies and registration of native modules

> **TL;DR** A module's dependencies are its initializer's parameters. In the design, generated `BakeNativeBundleModules` registers it and a missing module fails the compiler or a boot check. No host consumes that registration or runs that check today.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

A brownfield module needs its screen or Activity, and the old registry passed those through typed context keys.
A module left out of a host must fail before users see it, not on the first call.
Part of [Native module specs](../native-module-specs.md); builds on [native-module-registry.md](../native-module-registry.md).

No host runtime runs these contracts today; the main page says what hosts run instead.

## Decision

Dependencies are initializer parameters in each language's own form.
Swift has `init(screen: OrderViewController)`, Kotlin `class OrderScreenModule(private val activity: Activity)`, Rust a struct's fields.

There are no context keys: the typed keys, `setWeak` and `E_CONTEXT` are gone.
A module that must not keep its screen alive holds it weakly (`weak var`).

The generated registration does the registering; nobody writes a table by hand.

| Generated | Holds |
|---|---|
| `BakeNativeBundleModules.entries` | the modules the generated code creates itself, fresh for each root: those in `bake-modules.json` (from a registry); a Kotlin constructor that takes `Context` gets the view's |
| `BakeNativeBundleModules.root(...)` | the registry a screen takes: the entries, plus one typed parameter per app module the bundles call |
| a parameter of `root(...)` | required when the bundles call the module unguarded, optional (`= nil`) when every call is guarded by `hasNative` |

```swift
BakeNativeView(bundle: bundle, modules: BakeNativeBundleModules.root(orderScreen: OrderScreenModule(screen: self)))
```

That is the generated doc comment's form; no host view takes `modules:` today.
The brownfield `OrderScreen` registers by hand instead: `root.registerModule("OrderScreen") { method, args in ... }` in `examples/ios-brownfield/App/EmbeddedDemos.swift:159`.

The generator does not read Swift, Kotlin or Rust to see whether an initializer takes arguments.
So every app module is a parameter (one that needs nothing is passed as `FormatModule()`), and registry modules are entries.
The layers (built-ins, then app, then root) and "a root's registry is final before its bundle runs" are as in the registry doc.

| A missing module is caught by | When |
|---|---|
| The compiler: `root(...)` has a required parameter per unguarded module, typed by its spec | building the host: a module or a dependency left out, or of the wrong type |
| A boot check of `requires.nativeModules` against the sealed registry; `bake build` writes that list, but no host checks it yet | launching a bundle the host was not built with, such as an OTA update that calls a module this app lacks |

The DSL is gone from the contracts: the generated Rust glue implements `NativeModule::definition` itself, so `definition` is a reserved member name.
The glue builds members through a generated-code-only API: `BakeNativeGenerated` in Swift (an `@_spi`) and Kotlin, `bake_runtime::modules::generated` in Rust.
The runtime that defines these APIs is not in this repository today (see the [main page](../native-module-specs.md)).

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Locked modules are entries; others become `root(...)` parameters | `packages/core/src/native-link.ts:227-229` | `calledSpecs(...)`, then `const auto = mods.filter((m) => m.locked)` | ✅ 2026-12-12 |
| E2 | An unguarded call makes a required parameter, a guarded one `= nil` | `packages/core/src/native-specs.ts:1766-1767` | `any ${c.spec.name}Spec` or `(any ${c.spec.name}Spec)? = nil` | ✅ 2026-12-12 |
| E3 | Kotlin modules that take `Context` get it | `packages/core/src/native-link.ts:724` | `${m.class}(${m.context ? 'context' : ''})` | ✅ 2026-12-12 |
| E4 | Context keys are gone | `git grep -n -e setWeak -e E_CONTEXT -- packages native registry` | no match, exit 1 | ✅ 2026-12-12 |
| E5 | `definition` is reserved | `pnpm exec vitest run packages/core/native-specs.test.ts -t "what a spec cannot say"` | `1 passed` (asserts `"definition" is used by the generated code`) | ✅ 2026-12-12 |
