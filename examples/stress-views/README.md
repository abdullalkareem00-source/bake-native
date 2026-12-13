# examples/stress-views

A native view stress test: 600 to 4,800 rounded tiles (2,400 by default), each one a real
native view (one core node, one host view; no canvas), on a grid whose colors draw a pixel-art
octopus. A plain `requestAnimationFrame` loop moves them by writing their inline `transform`.

On iOS the baked frame starts with 100 tiles spread across the grid. Each animation frame
adds another 100 during the fly-in. The title counts mounted tiles up to 2,400. This keeps
the navigation push from waiting for every UIKit view. Auto and Shockwaves use the full grid.

- **Touch motion (default)**: the tiles fly in from a scatter (about 2 s), then rest. Drag to push
  the tiles around the finger out of a round hole; they spring back home after it passes. Double
  tap for a shockwave ring over the whole grid. Tiles at rest are skipped, so views/frame is 0
  when nothing moves. Not measured: it writes only what a finger moves.
- **Auto motion** (`mode-auto`, what `measure-*.mjs` measure): 400 tiles a frame cycle through
  three formations (a wave over the grid, a vortex, the octopus) and blend between them; a Speed
  slider (0 to 3x).
- **HUD** shows the native Perf Monitor capsule's render cadence. Web and production cores
  show labeled rAF FPS. The other cards show JS loop time and transforms written per frame,
  averaged over 500 ms.
- **Controls** select the motion and tile count (600, 1,200, 2,400, or 4,800).
- **How a frame moves views.** The loop writes numeric transforms to each tile's
  `style.transform` signal in one `scope.batch`. Eligible native bindings use Direct
  Update by default. Build the native bundle with `BAKE_DIRECT=0` to measure the same
  numeric transforms through the normal batch path.
- `bake inspect state stress` returns the raw benchmark counters (`fps`, `jsMs`, `jsMaxMs`, `viewsPerFrame`,
  `n`, `frames`, plus `mode` (touch or auto), `peakViewsPerFrame`
  (the largest frame of the window) and `writes` (transforms written since start)); on the web
  they are `window.__stress`.

## Touch physics

Each tile has an offset from its home cell and a velocity. Every frame (in steps of at most
1/60 s), for each tile that is awake or inside a push:

- **Push**: within `R_OUT` = 0.165 × stage width of the finger, the tile springs toward a target
  pushed outward along the radius, from distance d to d + `R_IN` × (1 − d / `R_OUT`)^1.3 with
  `R_IN` = 0.12 × width. The map is monotonic in d, so no tile lands inside the hole of radius
  `R_IN` and the rows bunch at its rim like a lens, bending less with distance.
- **Spring**: stiffness 170 /s², damping ratio 0.62 toward that target (home once the finger is
  gone), so a passing finger leaves a short wake that settles in under a second.
- **Shockwave** (two taps within 300 ms and 40 px): a ring leaves the tap at 700 px/s, 28 px wide,
  pushing tiles outward (9,000 px/s² at the start, fading over 1.1 s).
- **Rest**: a tile within 0.05 px of home and slower than 2 px/s snaps home, is written once more
  and sleeps. A transform is written only when the offset changed by 0.1 px since the last
  write; with nothing awake and no touch the loop does no work.

Input is the stage's `onPointerDown` / `onPointerMove` / `onPointerUp` / `onPointerCancel` with
pointer capture (a cancel, when the platform takes the touch for a scroll or a back gesture, ends
the push like a release). React and Octane measure the stage with `getBoundingClientRect()`
at each press and subtract its origin from `clientX` and `clientY`. Both use viewport coordinates,
so scrolling between presses keeps the push under the finger. On release the hint shows the
last position in stage pixels. The stage sets `touch-action: none` on every target, so a drag
pushes the tiles in any direction. Drags outside the stage still scroll the page.

## Run

```sh
node packages/core/bake.ts build --target web --root examples/stress-views   # web: dist/web
pnpm ios                 # iOS brownfield (examples/ios-brownfield)
pnpm android:brownfield  # Android brownfield (examples/android-brownfield)
```

## Measure

```sh
node examples/stress-views/measure-web.ts [--seconds 8] [--json out.json]   # Playwright Chromium
node examples/stress-views/measure-native.ts --target windows --pid <pid> [--json out.json]
node examples/stress-views/measure-native.ts --target android --device <serial> [--json out.json]
```

Both scripts switch the app to Auto (`mode-auto`). For each tile count, `measure-native.ts`
uses `bake inspect act` to select the count and waits for the app to settle. It reads the app
state and the runtime counters for JavaScript, batch encoding, and core commits. The output
also includes UI-thread frame work, Hermes heap, and process memory.

`measure-web.ts` reads the same app numbers plus Chromium's script / style / layout time per
frame (DevTools `Performance.getMetrics`). Headless Chromium runs rAF at 60 Hz.

### Android Shockwave

Build the standalone Release with `VITE_STRESS_TRACE=1` and `BAKE_RUST_FEATURES=perf-monitor`.
Make one APK with `BAKE_DIRECT=0` and one with `BAKE_DIRECT=1` from the same checkout.
Run `node examples/stress-views/measure-shockwave-android.ts --device <serial> --apk <apk> --runs 1 --out <dir> --x <stage center x> --y <stage center y>`
in alternating order on the same device. The script measures the 1.1 s after a Shockwave
starts and saves logcat, frame stats and SurfaceFlinger output. Check that the Direct Update
build reports direct cells and the batch build reports none. Presentation FPS is absent
when SurfaceFlinger supplies no presents.

## Where a frame's time goes (Windows, 2,400 views, 400 moved)

| Stage | Thread | Before | After |
| --- | --- | --- | --- |
| The loop (400 transforms computed, signals set) | JS | 1.9 ms | 2.0 ms |
| Whole rAF callback (loop + Octane + batch encode) | JS | 13.6 ms | 13.3 ms |
| of which batch encode (36 KB) | JS | 8.0 ms | 7.2 ms |
| Core commit (style + layout + specs / ops) | core | 15.5 ms | 8.0 ms |
| of which style | core | 11.4 ms | 3.1 ms |
| Host applies the ops (UI thread, p50) | UI | 1.7 ms | 1.6 ms |
| FPS | | 34 | 45 |

The core change: an `update` whose only change is the inline `style.transform` no longer
cascades the element (twice: once for its parent's role scan, once for itself). The previous
computed style gets the new transform (`StyleResolver::with_inline_transform`). The fast path
is refused whenever a cascade could answer differently: a rule declares `transform`, or the value
uses `var()` / `env()` / `attr()`, is `!important`, a CSS-wide keyword or invalid.
`BAKE_STYLE_VERIFY` checks the result against a full cascade
(`bake-document/tests/stress_transform.rs`, `bake-css/tests/inline_transform.rs`).

## Batch op, patched op generation, one parse (2026-11-28)

Three more changes, after the restyle above:

1. **`set-transform` batch op** (`batch.oschema`, op 13): an update whose only change is
   `style.transform` (Octane's update classifier tells host-runtime.js) goes as the transform
   alone, numeric transforms as numbers. The batch writer no longer encodes the class and the
   whole style object per view, and the core never parses a numeric transform.
2. **Patched op generation**: a commit that patched the last commit's views diffs only the views
   it changed (`OpGen::commit_patch`), not all of them.
3. **One parse**: the transform-only restyle parses a string transform once (it parsed it to
   validate, then again to compute), and `set-transform` updates the node's props in place.

Windows, same machine (59 Hz display, shared with other build lanes: absolute numbers vary
run to run by up to 2x, so each figure is the best of 3 interleaved runs; FPS cannot pass the
display's ~60), 400 views moved per frame:

| Views | Stage | Before | 1. op | 2. opgen | 3. parse | Final (Strings) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 2,400 | rAF callback (JS) ms | 18.3 | 10.1 | 13.6* | 12.0 | 13.1 |
| 2,400 | of which batch encode ms | 9.9 | 2.0 | 2.7 | 2.4 | 3.5 |
| 2,400 | batch KB | 35.5 | 21.5 | 21.5 | 21.5 | 23.8 |
| 2,400 | core apply ms | 1.6 | 2.0 | 2.7 | 0.7 | 0.2 |
| 2,400 | core commit ms | 11.8 | 6.8 | 6.3 | 5.0 | 6.7 |
| 2,400 | op generation ms | 4.1 | 3.5 | 1.1 | 1.0 | 1.1 |
| 4,800 | core commit ms | 17.6 | 15.9 | 5.7 | 5.8 | 6.5 |
| 4,800 | op generation ms | 7.4 | 7.9 | 1.5 | 1.0 | 1.8 |

(* noise: steps 2 and 3 do not touch JS.) Per frame, JS + core went from about 30 ms to about
17 ms at 2,400 views and from 37 to 18 ms at 4,800 (the op generation no longer grows with the
view count). What is left on the JS thread is mostly Octane turning 400 signal writes into
update commands (rAF callback minus the loop and the encode: about 6 ms); JS and the core still
run one after the other.

## Octane's style bindings and JS / core pipelining (2026-11-28)

Two more changes, after the three above:

1. **Octane host binding flush** (`patches/octane@0.27.1.patch`): a bound style object whose
   signal keys change is compared and rebuilt by those keys only (it was rebuilt, deep-compared
   with the committed one twice and walked again by the transform-only classifier); the update
   classifier gets the changed keys, so host-runtime.js marks a transform-only update without a
   props walk.
2. **Pipelining**: the commit of timer output runs on a
   commit worker while JS runs the next callback (`BAKE_PIPELINE=0`: serial).

Where the rAF callback's time went before (2,400 views, wall-clock counters in a profiling
build, per frame): the loop 2.2 ms (of which signal writes 0.8 and the batch's notification 0.4),
Octane's flush 6.6 ms = per-record work 4.7 (two deep style compares 1.1 + 1.1, signal reads 0.8,
transform-only classifier 0.9, props copy 0.3, the rest bookkeeping) + batch encode 1.6 + setup
and freeze 0.3. After 1.: per-record work 1.5 ms.

Windows, best of 3 interleaved runs (59 Hz display: ~60 FPS everywhere; frame = rAF callback +
apply + commit when serial, the longer of JS and the commit when pipelined):

| Views | Stage | Before | 1. Octane | 2. pipelined |
| --- | --- | ---: | ---: | ---: |
| 600 | frame ms | 10.6 | 8.1 | 5.5 |
| 1,200 | frame ms | 11.3 | 8.7 | 5.8 |
| 2,400 | frame ms | 11.9 | 9.1 | 5.8 |
| 2,400 | rAF callback ms | 8.2 | 5.4 | 5.4 |
| 2,400 | core commit ms | 3.2 | 3.3 | 3.3 (worker) |
| 4,800 | frame ms | 12.9 | 10.2 | 6.0 |
| 4,800 | core commit ms | 4.2 | 4.2 | 4.2 (worker) |

## Results (2026-11-28, before → after the two fixes above)

Windows: x64 desktop PC (shared with other build lanes), release exe + perf monitor, window
916×859. Android: emulator BAKE_Win_Pixel (x86_64, `-gpu swiftshader_indirect`: software GL, so
host rendering is far slower than any phone), release core + perf monitor, debug APK; the Android
host serves no inspect transport yet, so its FPS / JS ms come from the HUD, its UI-thread frame
time from `dumpsys gfxinfo` and memory from `dumpsys meminfo` (total PSS). Web: Playwright
Chromium 159, headless, 400×820 (rAF capped at 60 Hz).

| Platform | Views | FPS | JS loop ms | rAF callback ms | Batch encode ms | Core commit ms | Host frame p50 ms | Memory MB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Windows | 600 | 39 → 54 | 1.9 → 2.2 | 12.7 → 12.2 | 7.4 → 6.3 | 12.6 → 5.4 | 1.2 → 1.2 | 249 → 193 |
| Windows | 1,200 | 37 → 51 | 2.1 → 2.5 | 13.1 → 12.4 | 7.6 → 6.5 | 13.7 → 6.3 | 1.4 → 1.4 | 255 → 201 |
| Windows | 2,400 | 34 → 45 | 1.9 → 2.0 | 13.6 → 13.3 | 8.0 → 7.2 | 15.5 → 8.0 | 1.7 → 1.6 | 268 → 225 |
| Windows | 4,800 | 31 → 39 | 2.0 → 2.3 | 13.7 → 13.3 | 8.0 → 7.1 | 18.4 → 11.4 | 2.3 → 2.3 | 311 → 297 |
| Android emu | 600 | 21 → 30 | 1.1 → 3.2 | | | | 34 → 38 | 191 → 189 |
| Android emu | 1,200 | 15 → 28 | 1.1 → 2.0 | | | | 34 → 40 | 189 → 193 |
| Android emu | 2,400 | 14 → 20 | 1.1 → 1.7 | | | | 48 → 53 | 219 → 221 |
| Android emu | 4,800 | 12 → 14 | 2.0 → 1.8 | | | | 48 → 53 | 311 → 325 |
| Web (Chromium) | 600–4,800 | 60 (cap) | 0.4–0.5 | script 2.0–2.1 | | style 1.2–1.9, layout 0.0 | | JS heap 12–31 |

Windows memory is private bytes (the before run had been up longer); Android FPS is frames
rendered per second over 8 s (gfxinfo), the HUD showed 15 / 16 / 14 / 11 → 28 / 27 / 26 / 8 at
one instant. The Android emulator's frames are bound by software rendering (p50 34–53 ms on the
UI / render threads), so its numbers say little about a phone.
