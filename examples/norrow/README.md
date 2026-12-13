# Norrow

A small black-and-white shop, and BakeNative's promo app: one `.tsrx` source that runs as native
views on iOS, macOS, Android and Windows, and on the web. Norrow and its makers are fictional;
the catalog (3,000 products), the orders and the live delivery are generated on the device with
no network, so every run looks the same.

| | Light | Dark |
| --- | --- | --- |
| Shop | ![](screenshots/web-shop-light.png) | ![](screenshots/web-shop-dark.png) |
| Browse | ![](screenshots/web-browse-light.png) | ![](screenshots/web-browse-dark.png) |
| Browse, loading | ![](screenshots/web-browse-loading-light.png) | ![](screenshots/web-browse-loading-dark.png) |
| Product sheet | ![](screenshots/web-product-light.png) | ![](screenshots/web-product-dark.png) |
| Bag sheet | ![](screenshots/web-bag-light.png) | ![](screenshots/web-bag-dark.png) |
| Orders, live | ![](screenshots/web-orders-live-light.png) | ![](screenshots/web-orders-live-dark.png) |
| Orders, signal lost | ![](screenshots/web-orders-lost-light.png) | ![](screenshots/web-orders-lost-dark.png) |

These are the web build (Chromium, 390 x 844 at 3x, `node examples/norrow/tools/web-shots.ts`).
More states are in `screenshots/`: `web-browse-empty-*` (no match), `web-bag-empty-*`,
`web-orders-*` (before tracking), `web-orders-locating-*` (loading) and `web-shop-refreshing-*`.

On iOS (the iPhone Duo simulator, folded, in the brownfield app; no HUD, no debug UI):

| | Light | Dark |
| --- | --- | --- |
| Shop | ![](screenshots/ios-shop-light.png) | ![](screenshots/ios-shop-dark.png) |
| Browse | ![](screenshots/ios-browse-light.png) | ![](screenshots/ios-browse-dark.png) |
| Product sheet (SwiftUI sheet) | ![](screenshots/ios-product-light.png) | ![](screenshots/ios-product-dark.png) |
| Bag sheet | ![](screenshots/ios-bag-light.png) | ![](screenshots/ios-bag-dark.png) |
| Orders, live | ![](screenshots/ios-orders-live-light.png) | ![](screenshots/ios-orders-live-dark.png) |
| Brownfield: the store pushed from the app's native screen, 0.6 s after the tap | ![](screenshots/ios-brownfield-store-light.png) | ![](screenshots/ios-brownfield-store-dark.png) |

## What it shows off

- **Instant first screen.** Shop is baked at build time (`frame.baked`) and drawn before Hermes
  starts; JavaScript then adopts it and creates 0 views. It renders from constants and the
  signals' initial values only; nothing ticks until you tap.
- **Brownfield, instant.** In the iOS brownfield app (an existing UIKit app), the "Norrow shop"
  row of its native home screen pushes the store directly with its baked first frame.
- **A long, smooth list.** Browse is a `List` (`@bake-native/octane`) of 3,000 products: only
  the rows on screen exist, and scrolling rebinds a fixed pool of rows. Search and the category
  chips (an inner horizontal scroller) filter it.
- **Live data on signals.** Live delivery tracking writes signals once a second
  (`src/store.tsrx`): the ETA, the distance, the courier's position on the SVG map (the circle's
  `cx` / `cy`) and the steps' classes are handles bound straight to those nodes. A tick updates
  them; no component renders.
- **Native controls in sheets.** The product sheet is a `<dialog>` (a SwiftUI sheet on iOS and
  macOS, a bottom sheet on Android) with the platform's picker, switch and date picker, and a
  quantity stepper.
  "Add to bag · $176" and "Check out · $310" name their action and amount.
- **Native header.** `Header` (`@bake-native/octane/ui`) is the system navigation bar with a
  large title and two bar buttons (Refresh, Bag with a badge).
- **Skeletons.** The first visit of Shop or Browse after launch shows content-shaped skeletons
  with a sweeping shine (a `transform` keyframe on the compositor), as shopping apps do.
- **Motion.** The tab underline slides, the step dots fill, the live dot pulses. One easing
  (`--ease`); `prefers-reduced-motion` turns it all off.
- **Dark mode.** Semantic tokens in `src/styles.css`, redefined under `prefers-color-scheme: dark`.
- **States.** Loading (skeletons, finding the courier, paying), empty (no search match, empty
  bag), error (the courier's signal drops 40 s into the delivery and comes back, with "Refresh
  location"; a bag over the $1,500 demo card limit is declined; Shop and Browse show a "Try
  again" banner when a refresh fails, which this offline demo never does).

## Design system

Black and white: white pages, near-black text (`#141414`, never `#000`), the accent is the ink
itself (black primary buttons in light mode, white in dark), neutral tiles behind each product's
line drawing (`src/Art.tsrx`: `<img>` is not drawn on native targets yet). One radius scale
(8 / 12 / 16), an 8 px spacing grid, a type scale of 12 / 13 / 15 / 17 / 24 / 48 with numbers and
units at 2:1, two control heights (44 / 36) and one line-icon set (`src/Icons.tsrx`).

## Filming

The app has no debug UI: no HUD, no logs on screen, no developer buttons, on every target and
with every launch argument below. Every run starts in the same state (Shop, an empty bag, order
#4821 out for delivery, prices "Updated 5 min ago").

Build once (needs `pnpm install`, the Rust toolchain and `pnpm hermes`):

```sh
node packages/core/bake.ts build --root examples/norrow --target web,ios,mac,android,windows --bake
```

| Platform | Run |
| --- | --- |
| Web | `npx vite preview --outDir examples/norrow/dist/web` (or any static server on `dist/web`); 390 x 844 for the phone look |
| iOS brownfield | `examples/ios-brownfield/build-octane.sh`, then build the brownfield app (its README); its home screen's "Norrow shop" row opens the store (no HUD), or launch with `-BakeE2EOpen norrow` to open it directly |
| macOS / Windows | `cargo run --manifest-path native/rust/Cargo.toml -p bake-host-gpui --bin bake_desktop -- --bundle examples/norrow/dist/mac/app.hbc --baked examples/norrow/dist/mac/frame.baked` |
| Android brownfield | `pnpm android:brownfield` (`examples/android-brownfield`) |

A good take: launch (the baked Shop is there at once) → Browse (skeleton, then 3,000 rows;
scroll fast) → open a product, "Add to bag" → Orders → "Track live" (the courier drives the map;
at 40 s the signal drops and comes back) → toggle dark mode.

```sh
xcrun simctl launch <UDID> com.bakenative.examples.brownfield -BakeE2EOpen norrow
```

## Native tab bar

The section switcher is one component, `TabBar` in `src/Tabs.tsrx` (`tabs` with `id`, `label` and
`systemImage`, `selected`, `onSelect`).

## Notes for Octane / BakeNative (found while building it)

- A component that reads a module signal from another file (`track$.get()`) did not render again
  on the web when the signal changed unless the entry module imports `octane/signals` before the
  component modules. `App.tsrx` does that first.
- `class={handle$}` on an element of a component with a scoped `<style>` puts the handle's field
  names in the class list on the web (`class="key kind create site cells tsrx-…"`). The bound
  elements live in style-less components (`Step`, `CourierMap` in `Orders.tsrx`) and their rules
  in `styles.css`.
- `signal$` called in a callback (`[1, 2, 3].map((z) => signal$(…, { key }))`) shares one
  declaration site even with distinct keys; each signal is declared on its own line.
- Signals declared in a plain `.js` module fail the native build's first-render check (no signal
  owner), and a `derived$` in such a module pulled in `AbortController` / `scheduler` and failed
  the fail-closed lint. The store is `store.tsrx`, compiled by Octane.
- The element that contains a scoped `<style>` does not get the scope class itself; components
  return a fragment with the `<style>` first.
- parity5 (macOS vs Chromium): an inline `<svg>` in a block is 96 px tall natively but taller in
  Chromium (its line box adds the descender); the product drawings are `display: block`. The tab
  underline's `transform: translateX(…)` is drawn in the right place, but the native layout dump
  reports the untransformed rect, so parity5 reports a rect difference for Browse and Orders.
- iOS: the text of a `<button>` is drawn from the button's top-left padding (the core folds it
  into the StyledButton's text runs), not centered by its flex box, even inside a `<span>` with
  `display: block`. Buttons here are `<div role="button">` (with `aria-disabled`).
- iOS: a CSS `color` (by class) on an element inside an `<svg>` is not applied; the shapes take
  the `<svg>` element's color. The delivery map is two stacked `<svg>`s, one per color.
- iOS: in a `<dialog>` sheet, `<input type="range" min="1" max="5" value="1">` drew its thumb in
  the middle. Quantity is a −/+ stepper instead.
- No `box-shadow`, `text-overflow`, `font-variant-numeric` (live numbers can shift by a pixel as
  digits change) or `line-through` (a sale shows a "Sale" badge instead of a struck price).
- `Header`'s `bag` symbol has no glyph on Windows and Android, which show the item's title.
