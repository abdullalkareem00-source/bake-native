# Radix components on native

> **TL;DR** The shadcn files on Radix's Popper, menus, Select, Navigation Menu, form controls, Tabs, Collapsible, Accordion, Slider and Scroll Area run unedited. Native builds swap those packages for the stand-ins in `packages/react/radix/`; what a stand-in cannot honour throws.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: reference

Part of [React shadcn/ui on native](../react-shadcn-native.md). The dialog layer they build on is in [radix-dialog.md](radix-dialog.md).

## Problem

These Radix packages place content with `@floating-ui/dom`, collect items with `Node` and MutationObserver, dispatch CustomEvents and render hidden form inputs.
Native targets have none of these, so the published packages do not build there.

## Decision

Each module below resolves to a file in `packages/react/radix/` on native targets; the file's header lists every difference.

| Module | On native |
|---|---|
| `react-popper` (`popper.js`) | The content wrapper is a popover in the top layer: `auto` inside a DismissableLayer, whose light dismiss reaches `onInteractOutside` / `onDismiss`. The anchor gets `anchor-name`; the wrapper `position-anchor` and `anchor()` insets |
| (placement) | Side, shift, available size, arrow and transform origin come from `@floating-ui/core` with Radix's middleware chain (offset, shift with limitShift, flip, size, arrow, transformOrigin), over element-handle boxes and the visual viewport |
| (published values) | `data-side`, `data-align`, `--radix-popper-transform-origin`, `--radix-popper-available-width/height`, `--radix-popper-anchor-width/height` |
| (scroll) | The core resolves `anchor()` after layout, so the content follows its anchor as the page scrolls; the measured position is the fallback and the offsets are margins |
| (limits) | A `virtualRef` anchor has no `anchor-name`: plain insets at the measured point, no source. The press that shows content does not light-dismiss it. `collisionBoundary`, `hideWhenDetached`, `updatePositionStrategy: 'always'`, and the Arrow's `asChild` / `style` throw |
| `react-tooltip`, `react-hover-card` | on the native Popper. Tooltip: one open at a time; the grace area is the provider's `skipDelayDuration`. HoverCard: `onTouchStart` on its trigger throws |
| `react-menu` (DropdownMenu, ContextMenu, Menubar) | Keyboard and pointer tracking listens on the anchor and content; there is no window blur. An item's selection is a plain event of type `menu.itemSelect` (`preventDefault` keeps the menu open), run from the item's `onClick` for Enter, Space or a pointerup of a press started elsewhere. Typeahead reads the item's text from its children |
| (triggers) | A trigger opens on a primary press without Control (a touch host reports no `ctrlKey`). ContextMenu opens at the point of a secondary-button or Control press, or a touch or pen held 700 ms, through a `virtualRef`; `-webkit-touch-callout` is not set |
| `react-select` | The closed list is mounted in place, not shown; the selected ItemText hands its children to the Value. `name`, `form` and `autoComplete` throw. The release of the opening press selects nothing. The viewport scrolls with `scrollTo()`; its `flex: 1` is written as longhands. A visual viewport resize closes it. `position="item-aligned"` (the default) throws: use `position="popper"` |
| `react-navigation-menu` | A Link's `onSelect` gets a plain event of type `navigationMenu.linkSelect`; the Link closes the nearest root content through React context. The List's track renders the Indicator. Viewport and Indicator read boxes after each render and on a visual viewport resize. Links and Triggers take `tabIndex={-1}` while out of the tab order. The focus proxy is a transparent 1px span; no `<span aria-owns>` |
| (outside) | A press outside the open content closes it. `onFocusOutside` on Content throws; `onInteractOutside` hears presses only |
| `react-checkbox`, `-switch`, `-radio-group` (`form-control.js`) | The `<button>` alone, with `role`, `aria-checked` (`"mixed"` when indeterminate), `aria-required` and `data-state`. Native targets submit no forms: `name`, `form` and a checkbox's or switch's `value` throw. An arrow key selects the newly focused radio through `onValueChange`; the item's `onClick` does not run |
| `react-avatar` | The `<img>` is the probe: mounted while it loads, transparent and out of flow over the fallback; its `load` / `error` set the status. `onLoadingStatusChange` and `delayMs` work; `asChild` on the image fails the element check |
| `react-tabs` | A mouse selects on `pointerdown` (primary, no Control); touch and pen on the press. `onMouseDown` on a trigger throws. A panel selected at mount that runs an animation throws (no inline `animation-duration`) |
| `react-collapsible` | The published measure (`getBoundingClientRect()` with `animation-name: none` and `transition-duration: 0s` written on the element), published as `--radix-collapsible-content-height` / `-width` through the `style` prop, on the frame after on the first screen. A content open at mount takes `animation-name: none` and `transition-duration: 0s` through `style` until its first toggle |
| `react-accordion`, `react-collection` | Triggers register in mount order with their disabled state; arrows, Home and End move focus through the enabled ones. The content is the native Collapsible |
| `react-roving-focus`, `react-label` | Roving tabindex without CustomEvent or `onMouseDown`. Label activates its control without `onMouseDown` |
| `react-slider` | No form input: `name` and `form` on Slider and `name` on a Thumb throw. Thumb size from `offsetWidth` / `offsetHeight` after each render. `left: calc(P% + Opx)` is `left: P%` plus `margin-left: Opx`; the transform is the orientation's value |
| `react-scroll-area` | No `<style>`. Sizes are read on each `layout` event, first on the frame after mount. The viewport's `scroll` event moves the thumb through `style`; a drag or track press calls `scrollTo()`. A wheel over a scrollbar scrolls the viewport (desktop and Android; iOS has none). The content is `min-width: 100%; width: fit-content`. Type `hover` uses `pointerenter` / `pointerleave` |

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Every module in the table behaves as listed | `pnpm exec vitest run packages/react/radix.test.ts` | `86 passed`, 0 failed | ✅ 2026-12-12 |
| E2 | Popper options native cannot honour throw | `pnpm exec vitest run packages/react/radix.test.ts -t "Popper options"` | `1 passed` | ✅ 2026-12-12 |
| E3 | A press outside an open Navigation Menu closes it | `pnpm exec vitest run packages/react/radix.test.ts -t "press outside the open content"` | `1 passed` | ✅ 2026-12-12 |
| E4 | Popper placement matches Floating UI over the same boxes | `pnpm oracles` | ends `oracle-gaps: done` with no failing file | ⏳ multi-minute gap run, not started |
| E5 | The core resolves `anchor()` after layout and follows the anchor as its container scrolls | `cargo test --manifest-path native/rust/Cargo.toml -p bake-core anchor_insets_resolve_against_the_laid_out_anchor` | `1 passed` | ⏳ compiles the Rust workspace, not run |
