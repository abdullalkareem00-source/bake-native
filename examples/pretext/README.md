# Pretext on BakeNative

[Pretext](https://github.com/chenglou/pretext) lays text out in JavaScript: `prepare(text, font)`
measures and analyses a text once, then `layout()` / `layoutNextLine()` are arithmetic. This example
runs three of its demos on BakeNative, where the widths come from the host's own text system
(`@bake-native/octane`, CoreText on iOS) instead of a browser canvas, so the lines Pretext computes are
the lines the app draws.

| Tab | What it shows | From Pretext |
| --- | --- | --- |
| Editorial | A multi-column article that reflows around five moving orbs every frame. Drag an orb, tap it to pause. | `pages/demos/editorial-engine.ts` (demo by @somnai_dreams) |
| Bubbles | Chat bubbles shrink-wrapped to the narrowest width that keeps their line count, next to the engine's CSS `fit-content`. Drag the width. | `pages/demos/bubbles.ts` |
| 10k chat | 10,000 messages, each shrink-wrapped, virtualized by exact heights (prefix sums, binary search). | the virtualization use case |

Each tab shows its own numbers: screen updates per second, the JS loop rate and `layout` time per frame, the relayout time on a
width change, preparation time, and whether the engine's own wrap of each bubble has the height
Pretext predicted ("lines match" / "heights match"). Frame times, memory and the Hermes heap come
from the framework's debug performance monitor (`-BakePerfMonitor 1` on a core built with
`perf-monitor`), not from the page: JS has no API to read those counters yet.

## How measuring works

- `@bake-native/octane` exports `measureText(text, font)`, `createMeasureContext()` and
  `installMeasureOnlyCanvas()`. On native targets they call `__bakeMeasureText(font, text)`, a JSI
  function the core installs on every runtime (`bake-runtime/src/text_measure.rs`): the CSS engine
  reads the `font` shorthand and the installed text backend measures the string on one line.
- `installMeasureOnlyCanvas()` defines an `OffscreenCanvas` whose 2D context only has `font`,
  `fontKerning` (no effect) and `measureText`. Pretext creates one to measure. Nothing draws:
  any other context type throws.
- Measuring happens in effects, never in render, because the build-time snapshot bake has no text
  system.
- Pretext picks its Chromium profile on native (there is no `navigator`) and needs no
  `Intl.Segmenter` for Latin, Hangul and emoji.

## Known limits

- The 10k chat windows rows in JS on scroll events (`List` v0.1 takes one row height only).

## Build

```sh
bake build --root examples/pretext --target ios,web
BAKE_APP=examples/pretext examples/ios-brownfield/build-octane.sh   # the iOS catalog entry
```

## Credits

Pretext and its demos: MIT, Pretext contributors (`src/vendor/pretext/LICENSE`). The editorial
engine demo and its article are by @somnai_dreams. The ports keep their logic and replace the DOM
writes with Octane components.
