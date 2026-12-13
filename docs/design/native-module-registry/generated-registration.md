# Generated module registration and the boot-check rule

> **TL;DR** `bake build` records which app modules a bundle calls and generates `BakeNativeBundleModules`, one typed parameter per module. Today no host consumes that code or runs the boot check: only the JS rule in `compat.ts` and its fixture remain.

Status: Done · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

A bundle can call a module its host does not register, for example an OTA bundle the host was not built with.
Typed generated registration catches it when the host builds; a boot check catches it at launch.
Both were built for the registry that the legacy hosts removed ([main page](../native-module-registry.md)).

## Decision

`bake build` keeps recording the calls in `manifest.json` and keeps running `bake native link`.

| Call in the bundle | Recorded in |
|---|---|
| `native.X` of an app module, unguarded | `requires.nativeModules`, sorted; `[]` when there are none |
| guarded by `hasNative('X')` or `'X' in native` | `requires.optionalNativeModules` |
| a core built-in or first-party module (`Clipboard`, `Linking`, `Share`) | not app modules; first-party ones go to `requires.modules` |
| dynamic `native[name]` | a use of every module the app declares in `native/` |

Calls are read from the bundle after dead target branches are dropped. Calls inside a library under `node_modules` count too.
A called module without a spec fails the build: `native.X: the app calls this module and there is no spec for it; declare it in native/x/X.native.ts (bake native new X)`.

| Family | Generated file | `root(...)` |
|---|---|---|
| iOS, macOS | `.bake/native/<target>/BakeNativeBundleModules.swift`; the app adds it to its target | `-> BakeNativeModuleRegistry`; required `any XSpec`, optional `(any XSpec)? = nil` |
| Android | `com.bakenative.generated.BakeNativeBundleModules` | `: List<BakeNativeModule>` (`com.bakenative.modules`); optional `XSpec? = null` |
| Windows | `bundle_modules.rs` in the `bakenative-app-modules` crate | `-> Vec<Arc<dyn NativeModule>>`; optional `Option<impl XSpec>` |

- **Apple shadowing.** The `BakeNativeAppModules` package defines a public `BakeNativeBundleModules` with only the first-party `entries`. The app-target file shadows it and adds the app's own parameters.
- **`entries`.** First-party and `bake add` modules take no initializer arguments (Kotlin: only a `Context`, in `modules(context)`), so the generated code creates them fresh for each root. The app owns the copied spec and code; the glue is regenerated on every build.
- **Views.** `BakeNativeAppViews.views()` is generated next to the modules.

The boot-check rule is `packages/core/compat.ts` `missingNativeModules`: `requires.nativeModules` minus the registered names, sorted, deduplicated, case-sensitive. A bundle without the field is not checked. Each missing module gives one line:

```text
native.OrderScreen: the bundle calls this module and this root does not register it (registered: Haptics, Platform, Storage); register it before launch
```

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | `root(...)` has one typed parameter per module on all three families | `pnpm exec vitest run packages/core/native-link.test.ts -t "BakeNativeBundleModules: the app"` | `1 passed` | ✅ 2026-12-12 |
| E2 | Required names are sorted; `[]` is kept; only an old bundle lacks the field | `node -e "import('./packages/core/compat.ts').then(m=>console.log(m.bundleRequires({nativeModules:['OrderScreen','Haptics']}).nativeModules, m.bundleRequires({nativeModules:[]}).nativeModules, m.bundleRequires({}).nativeModules))"` | `[ 'Haptics', 'OrderScreen' ] [] undefined` | ✅ 2026-12-12 |
| E3 | A guarded call is optional, even inside `node_modules` | `tests/fail-closed/fail-closed.test.ts:558` (excluded from `vitest.config.ts`) | `optionalNativeModules` is `['GalleryScreen']`, `nativeModules` is `[]` | ⏳ read only: the test runs `bake build` on a fixture app |
| E4 | The rule prints the fixture's message | `node -e "import('./packages/core/compat.ts').then(m=>console.log(m.missingNativeModulesMessage(['OrderScreen'],['Platform','Haptics','Storage'])))"` | the `text` line above | ✅ 2026-12-12 |
| E5 | No host runs the boot check | `git grep -l "does not register it" -- native` | no output, exit 1 | ✅ 2026-12-12 |
| E6 | Guarded and dynamic uses are tracked to their module; the boot-check fixture holds | a config file outside the repo, `export default { test: { root: '<repo>', include: ['packages/core/bundle-compat.test.ts'] } }`, then `pnpm exec vitest run --config <file> -t "b[a-z]+ check"` | `4 passed` | ✅ 2026-12-12 |

## Not doing

- Wiring the generated registry into `BakeNativeRootView`: a host change, outside this page.

## Risks

| Risk | Signal | Response |
|---|---|---|
| Generated code on all three families names types the hosts no longer ship: `root(...)` (Swift `BakeNativeModuleRegistry`, Kotlin `com.bakenative.modules.BakeNativeModule`, crate `bake-runtime`) and each `<Name>Spec` contract (Swift protocol `BakeNativeModule`, Kotlin `com.bakenative.modules.BakeNativeSpecModule`) | an app that compiles the generated code or a copied `bake add` module fails to build | port `root(...)` and the Spec contracts to `registerModule`, or stop emitting them |
| The boot-check test never runs | `vitest.config.ts:48` excludes `packages/core/bundle-compat.test.ts`, so `release.yml` skips it too | include it (its runtime-version test then fails: `native/apple/AppPackage.swift` is gone), or move the rule's test to `compat.test.ts` |
| `tests/compat/native-modules.json` `$comment` names removed Swift, Kotlin and Rust checks | a reader looks for `BakeNativeModules.missing` | rewrite the comment to name `compat.ts` only |
