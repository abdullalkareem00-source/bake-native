# Host checks at element creation

> **TL;DR** Host elements the build cannot read (spreads, run-time element types, `cloneElement`) are checked when React creates them, against the same `native-support.json`. On the first screen a failure fails `bake build`; later it throws, or drops and reports an attribute.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: explanation

Part of [React shadcn/ui on native](../react-shadcn-native.md).

## Problem

`bake build` checks every host element it can read: the tag, each attribute and each event. That stays.
Component libraries also create hosts the build cannot read, and shadcn/ui's files do it on every component.

## Decision

The React compiler (`packages/react/compiler.ts`) wraps each such site in a check from `packages/react/checked-host.js` (the `host` and `clone` calls).

| Pattern | Example | Checked |
|---|---|---|
| Spread onto a host | `<div data-slot="card" {...props} />` | explicit attributes at build time, the spread keys when the element is created (`host`) |
| Element type chosen at run time | `const Comp = asChild ? Slot.Root : "button"` | each branch the build can read at build time, the rest at creation (`host`) |
| `cloneElement` | Radix `Slot` | the added props against the cloned host, when it is cloned (`clone`) |

- **Where.** The app's source and the packages it imports alike: `node_modules` has no exemption. Only `react`, `react-dom`, `react-reconciler`, `scheduler` and `@bake-native/react`'s own modules are skipped; its `radix/` and `compat/` stand-ins are checked.
- **Same rules.** The check runs the build's support table (`native-support.json`, through `checkElement`) on the real tag and props.
- **Cost.** A passing site is remembered by site, tag, prop names and the values the table checks, so a re-render costs one lookup.

### When a site fails

| Where the site first renders | Result |
|---|---|
| The first screen (the bake) | `bake build` fails; the error names the site, the rule (`attribute-title`, `element-unknown`, ...) and the supported alternative |
| Later, an unsupported attribute through `host` | the attribute is dropped and reported once as a warning; the element renders |
| Later, anything else (style, handler, tag, `cloneElement`) | throws with the same message as the build |

Still build errors: a non-string, non-component element type (`react-element`), the reserved native view attributes (`data-bake-view`, `data-bake-props`), and anything in explicit JSX the support table rejects.

### Inline styles through a spread or clone

The CSS checks do not run on a device, so `checked-host.js` allows only an allowlist (`INLINE_STYLE_RULES`). Anything else throws.

| Allowed | Values |
|---|---|
| `pointerEvents` | `auto`, `none` (Radix sets it on a modal's content) |
| box and position | `position`, insets, sizes, `padding*`, `margin*`, `gap`s, `aspectRatio`, `zIndex`, `opacity` |
| `transform` | `translate*`, `scale*`, `rotate`, `rotatez` functions or `none` |
| colors | `color`, `backgroundColor`, `borderColor` |
| stand-in needs | `outline: none`, `display: flex / none`, `flexDirection: column`, `boxSizing: border-box`, flex longhands, `overflowX/Y`, `animationName: none`, `transitionDuration: 0s`, a dashed-ident `anchorName` |
| custom properties | `--*` with a finite number or a short value without `url()` |

`src` through a spread throws as well. Write other styles on the element, or use a class.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Spread and clone styles outside the allowlist fail closed | `pnpm exec vitest run tests/parity/fail-closed-regression.test.ts` | `9 passed` | ✅ 2026-12-12 |
| E2 | A runtime spread drops and reports an unsupported attribute once | `pnpm exec vitest run packages/react/native-reconciler.test.ts -t "runtime spread"` | `1 passed` | ✅ 2026-12-12 |
| E3 | The allowlist in this page matches the code | `packages/react/checked-host.js:27` | `INLINE_STYLE_RULES` lists the properties above | ✅ 2026-12-12 |
| E4 | Only React and its own modules are exempt from wrapping | `packages/react/compiler.ts:95` | `ownModule` excludes `radix/` and `compat/` | ✅ 2026-12-12 |
