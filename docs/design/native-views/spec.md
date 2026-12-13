# Native view spec: one file, slots by name, a signed shape

> **TL;DR** A view spec is `<Name>.native.ts` (or the older `<Name>.view.json`). It types props, events, commands and a size rule; validation fails closed; its canonical lines hash to the signature that `requires.views` and `provides.views` carry.

Status: Done · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

Every generated file and every compat check reads the same spec, so its rules must be exact.
A name the box or the DOM already owns, or a type the generated bases cannot decode by slot, must fail before generation.

## Decision

We will parse both formats into one JSON shape and check it in `parseViewSpec` (`packages/core/src/native-views.ts:302`).
`readViewSpec` picks the format by file name and is used by the catalog, the generator, the registration and `bake native types`.

| Rule | What the code does |
|---|---|
| Top keys | `format: 1`, `kind: "view"`, `name`, `element`, `doc`, `role`, `size`, `interactive`, `permissions`, `types`, `props`, `events`, `commands`, `$schema`; any other key fails |
| Types (v1) | props, command parameters and record fields are `string`, `number`, `boolean` or a string-literal union. A union is sent as its case index in declared order |
| Payloads | an event payload is a record of those types. Records as props, arrays and `unknown` are refused |
| Slots | props, events and record fields are numbered in name order; slots, not names, are what the generated host bases decode; no host runs them yet ([runtime.md](runtime.md)) |
| Size | `"css"` (0×0 unless CSS sizes it) or `{ "natural": [w, h] }`, optionally `"reports": true` (the view may report its own natural size) |
| Tag | `bake-` plus kebab case of `name` (`MapView` → `bake-map-view`); a spec with `element` uses that element (`video`) |
| Taken tags | `bake-container`, `bake-text`, `bake-image`, `bake-header`, `bake-tabbar`, `bake-ui` and `bake-ui-*` (`native-views.ts:251`) |
| `interactive` | boolean: the view handles its own gestures (WebView, MapView) |
| `permissions` | lowercase names (`camera`); rendering the view needs them in `bake.config.ts` (`permission-missing`, `build.ts:1480`) |

Validation fails closed with `view-spec` (malformed) or `view-spec-reserved` (a name already owned), at generation and at build. It refuses:

- box and global attributes as prop names: `class`, `style`, `id`, `hidden`, `title`, `role`, `tabIndex`, `width`, `height`, `aria*`, `data*` and the rest of `RESERVED_PROPS`;
- `on`-prefixed props, and events the box routes itself (`onClick`, `onPointer*`, `onKey*`, `onFocus*`, `onScroll*`, `onLayout`, `onChange`, `onDrag*` and more);
- two events with the same DOM type, a command or prop named like an `HTMLElement` member (`focus`, `remove`), a command named like a prop;
- keywords a generated language cannot take, and the command parameter names `promise` and `view`.

### The TypeScript form

`viewSpecJson` (`native-view-ts.ts`) reads the file into the JSON shape; `viewSpecTs` writes a JSON spec back as TypeScript.

| JSON | TypeScript |
|---|---|
| `name` | the one interface that extends `NativeView` (imported as a type from `@bake-native/core`) |
| `doc`, `role`, `size`, `element` | its JSDoc text, `@role`, `@size <w> <h> [reports]` or `@size css`, `@element` |
| `interactive`, `permissions` | `@interactive`, one `@permission <name>` each |
| `types` | exported string unions (enums) and interfaces (payload records) |
| `props.x` with `default` | an optional field `x?: T`, with `@default <JSON>` |
| `events.onX` with `throttleMs` | `onX(event: T): void` (no parameter: no payload), with `@throttle <ms>` |
| `commands.f` | `f(a: T): Promise<R>` |

A required field, a member that is neither, an event with two parameters, or an import from elsewhere is a `view-spec` error with its line.
`packages/core/native-views.fixture-video.json` keeps the old JSON `Video` spec as the generator's test sample.

### The signature

The canonical lines (`viewLines`) are hashed with FNV-1a 64. Docs and JSON key order do not change it; anything the generated host bases decode by slot does.
`interactive` and `permissions` add a line only when set.

Five of the live `Video` spec's lines:

```text
Video.view:video
Video.size:natural(300,150),reports
Video.prop.0.autoplay:boolean=false
Video.event.5.onTimeUpdate:{currentTime:number;duration:number}@250
Video.command.seek(number)->void
```

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Slots, validation and signature rules hold | `pnpm exec vitest run packages/core/native-views.test.ts packages/core/native-view-ts.test.ts` | `24 passed` | ✅ 2026-12-12 |
| E2 | The live Video signature | `packages/core/native-view-ts.test.ts:14` | `ae26a0af39526134` | ✅ 2026-12-12, in E1 |
| E3 | Key order and docs leave the signature alone | `packages/core/native-views.test.ts:107` | the test passes in E1 | ✅ 2026-12-12 |
| E4 | Reserved names fail with `view-spec-reserved` | `packages/core/native-views.test.ts:141` | the test passes in E1 | ✅ 2026-12-12 |

## Not doing

- Records, arrays and `unknown` as view values (later, as nested values).
- Optional or nested record fields (refused in v1).
