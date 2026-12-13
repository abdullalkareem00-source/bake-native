# Generated view files: one command, a pure function of the spec

> **TL;DR** `bake native view gen <spec>... [--out dir] [--check]` writes a view's component, types, web element base, Swift, Kotlin and Rust bases and C++ JSI glue. Output is a pure function of the spec; `--check` fails on a stale file.

Status: Done · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

The author of a view should write only its implementation: setters, command bodies and `emit` calls.
Registration, value conversion, thread hops, event writing and command dispatch are the same for every view, so they are generated.

## Decision

We will generate every file from the spec (`viewFiles`, `packages/core/src/native-views.ts:628`). The default output is `generated/` next to the spec.

React apps get `<Name>.js`, Octane apps `<Name>.tsrx`, picked as for `bake build`.
A spec with `element` (Video) gets no JS files: the element is its API.

| File | What it is | Used today by |
|---|---|---|
| `<Name>.js` or `<Name>.tsrx` | the component: on native it renders the view's tag with `data-bake-view` and `data-bake-props`, plus box props; on web it renders the custom element | web; native renders a plain box ([runtime.md](runtime.md)) |
| `<Name>.d.ts` | `<Name>Props`, `<Name>Ref`, payload and enum types | apps |
| `<Name>ElementBase.js` | web: a factory `<name>ElementBase(HTMLElement)` with typed properties batched into one `update(changed)` per task, throttled `emit*` (a `CustomEvent`) and command stubs | web |
| `apple/<Name>ViewSpec/<Name>ViewSpec.swift` | iOS and macOS base: `open class <Name>ViewSpec<V>` with typed setters, commands, `emit*`, a generated `apply` slot switch | no host |
| `apple/<Name>ViewSpec/<Name>ViewInterop.swift` | the interop half: fills a C++ table of command entry points with `@convention(c)` thunks | no host |
| `apple/<Name>ViewJSI/` | `<Name>ViewJSIApple.cpp` and `include/<Name>ViewJSIApple.h` (clang module `<Name>ViewJSI`): commands over a table of C function pointers | no host |
| `<Name>ViewSpec.kt` | Android base: the same in Kotlin, command entry points `@CalledFromNative` (kolibri) | no host |
| `<Name>ViewAndroid.h` | the kolibri bridge from `<Name>ViewJSI.h` commands to the Kotlin entry points | no host |
| `<snake>_view_spec.rs` | Rust: a trait, typed props decode, typed emitters, on `bake_runtime::native_views` | no host (crate gone) |
| `<Name>ViewJSI.h` | the commands as JSI host functions: reads `jsi::Value` arguments into C++ types, calls the platform bridge | no host |

The web implementation is hand-written next to the spec (`packages/core/views/WebView.web.js`, `examples/native-view/native/views/Swatch.web.js`).

### What the component writes on the native tag

- `data-bake-view`: `{ name, natural?, reports?, interactive?, events?, throttle? }` (`viewMarker`, `native-views.ts:612`).
- `data-bake-props`: the values by slot: booleans, numbers (an enum as its case index), strings, `null` for unset.
- The box props pass through: `class`, `style`, `id`, `hidden`, `role` (default the spec's), `aria-label`, `testID`.

### Web specifics

- The component calls `define<Name>Element()`, a factory, so native bundles drop the web element.
- It sets props as properties in a layout effect: Octane would set custom-element props as attributes, turning them into strings.
- It listens with `on<type>` props, which Octane binds as listeners.
- Ref methods call `viewCommand` (`packages/core/views.js:61`), re-exported by `@bake-native/octane` and `@bake-native/react`.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Generation is pure and `--check` catches drift | `pnpm exec vitest run packages/core/native-views.test.ts` | `14 passed`, including its tests at lines 229 and 350 | ✅ 2026-12-12 |
| E2 | Video's checked-in output is current | `pnpm exec bake native view gen --check packages/core/views/Video.native.ts` | exit 0, no output | ✅ 2026-12-12 |
| E3 | A spec with no checked-in output fails `--check` | `pnpm exec bake native view gen --check packages/core/views/MapView.native.ts` | exit 2, `generated view files are stale` | ✅ 2026-12-12 |
| E4 | The example's checked-in output is current | `pnpm exec bake native view gen --check native/views/Swatch.native.ts`, run in `examples/native-view` | exit 0, no output | ❌ 2026-12-12: exit 2, `Swatch.tsrx` and `SwatchViewSpec.swift` stale |

## Risks

| Risk | Signal | Response |
|---|---|---|
| Only `Video` output is checked in CI | E4 fails; the other first-party specs have no checked-in output at all (E3) | regenerate the example, and add first-party specs to the current-files test (`native-views.test.ts:333`) |
