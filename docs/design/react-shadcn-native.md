# React shadcn/ui on native

> **TL;DR** The shadcn CLI's files build for iOS, Android, macOS and Windows with no edits beyond their imports. `bake build` checks hosts at creation, stands in for DOM-driving packages, and lowers Tailwind v4. In `examples/react-shadcn` 51 CLI files run; recharts is web-only.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: explanation

## Problem

A React app adds shadcn/ui components with the shadcn CLI and must not edit the generated files.
The components render supported HTML (`div`, `p`, `button`) in the same React tree as `View`, `Text` and `Image`.
Three things stood in the way: props the build cannot see, packages that need a DOM, and Tailwind v4 output the engine does not read.

## Decision

We solve each obstacle in `bake build` and `@bake-native/react`, never in the app's component files.

| Part | What it does | Page |
|---|---|---|
| Host checks | spreads, run-time element types and `cloneElement` are checked when the element is created | [host-checks.md](react-shadcn-native/host-checks.md) |
| Radix dialog layer | portal, focus, dismiss, scroll lock, presence; the overlay press and the close request | [radix-dialog.md](react-shadcn-native/radix-dialog.md) |
| Radix components | Popper, menus, Select, Navigation Menu, form controls, Tabs, Collapsible, Slider, Scroll Area | [radix-components.md](react-shadcn-native/radix-components.md) |
| Other packages | vaul, cmdk, input-otp, embla, react-day-picker, react-resizable-panels, sonner, next-themes | [third-party-modules.md](react-shadcn-native/third-party-modules.md) |
| Tailwind v4 | lowering, `css.webOnly`, the control baseline layer | [tailwind.md](react-shadcn-native/tailwind.md) |

On native targets the build resolves each DOM-driving package to a stand-in in `packages/react/radix/` or `packages/react/compat/`, and `react-dom` to `packages/react/dom.js` (`NATIVE_MODULES`, `packages/react/compiler.ts`).
A stand-in follows one major version of its package; another installed major is the build error `react-native-module`, naming the version to install.
What a stand-in cannot honour throws with the supported alternative instead of being dropped.

### Scope

`examples/react-shadcn` is a gallery of 51 shadcn/ui 4.23.1 components (Nova preset) on web, iOS, macOS, Android and Windows.
Its first screen, a settings card with Card, Button and Dialog, is in the baked first frame (`app.baked`).

| Component | On native targets |
|---|---|
| 51 of the 52 files in `src/components/ui/`, Accordion to Tooltip ([README](../../examples/react-shadcn/README.md) table) | the CLI's file, unchanged except its imports: relative paths, and `cn` from the `cn` package for `@/lib/utils` |
| Chart | recharts on the web only (it reads `Intl`, `window`, `document`); native draws the same data with boxes (`src/demos/chart.tsx:54`) |
| Sidebar, Combobox, shadcn 4 chat components | not in the gallery |

`src/components/ui/primitives/popup.tsx`, the old app-owned stand-in, is imported by no component.

Still missing on native: `backdrop-filter`. The engine answers `@supports (backdrop-filter: ...)` with no, so the dialog's overlay dims without the blur.

### Parity with Chromium

`react-shadcn` is a five-target `parity5` variant (`tests/e2e/parity5/variants.ts`): the closed screen plus open dialog, popover, select, dropdown, tabs and accordion states.
`react-shadcn-dialog` compares the open dialog on web, iOS and Android; `react-shadcn-<id>` variants cover single gallery pages.
The pixel tolerance is 0.1 % (`maxDiffRatio: 0.001`, `tests/e2e/parity5/compare.ts`).

Last recorded (2026-12-11, [five-platform-parity-plan.md](five-platform-parity-plan.md)): the closed screen passes on iOS (4/4 cells, 0.000 %) and Android (2/2).
On Android `accordion-returns` passes; `dialog-open` is at 8.4 %, `popover-open` at 0.975 % and `dropdown-open` at 0.694 %.

Before these variants, the open dialog differed by 0.37 % with the Button fill and blur set aside on the web side. Neither named cause is recorded as fixed:

- The dialog is centred with a translate of half its size, so its edges fall on half device pixels and the rasterizers anti-alias them differently.
- Text under the translucent overlay is compared as part of the overlay's box, without the allowance glyphs get.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | None of the 51 files imports `./primitives/` or is an app-owned rewrite; `css.webOnly` stays capped; five targets declared | `pnpm exec vitest run tests/parity/shadcn-burndown.test.ts` | `3 passed` | ✅ 2026-12-12 |
| E2 | The CLI's Dialog, Popover, Tooltip, Tabs, menus, Accordion, Collapsible, Slider and Scroll Area work on a native host | `pnpm exec vitest run tests/e2e/react-shadcn/gallery.headless.test.ts` (macOS or Windows; builds the example, needs `bake_gpui_check`) | the file passes, 0 failed | ⏳ builds the example, not run |
| E3 | The Radix and package stand-ins behave as the pages say | `pnpm exec vitest run packages/react/radix.test.ts packages/react/compat.test.ts` | `102 passed`, 0 failed | ✅ 2026-12-12 |
| E4 | Hosts the build cannot read fail closed | `pnpm exec vitest run tests/parity/fail-closed-regression.test.ts` | `9 passed` | ✅ 2026-12-12 |
| E5 | No component imports the old stand-in | `grep -rl "primitives/popup" examples/react-shadcn/src` | no output | ✅ 2026-12-12 |
| E6 | On Android, the closed screen and `accordion-returns` match Chromium; the open dialog, popover and dropdown do not yet | `PARITY5_ONLY=react-shadcn E2E_ANDROID_SERIAL=<serial> pnpm --filter @bake-native/e2e-tests parity5:android` (`tests/e2e/parity5/README.md` lists its env and the other targets) | the closed-screen and `accordion-returns` cells within `maxDiffRatio` in `tests/e2e/.e2e/parity5/summary.md`; `dialog-open`, `popover-open` and `dropdown-open` still over it | ⏳ needs an Android device |
| E7 | Every page of this set passes the gate | `node tools/doc-page.ts docs/design/react-shadcn-native.md docs/design/react-shadcn-native/*.md` | 6 lines `passes` | ✅ 2026-12-12 |

## Not doing

- recharts on native targets: it reads `Intl`, `window` and `document`; the demo branches on `import.meta.env.BAKE_TARGET`.
- A blur for `backdrop-filter`: iOS offers no public API that matches Chromium's backdrop blur (`css-backdrop-filter` in `native/rust/crates/bake-css/src/support.rs`).
