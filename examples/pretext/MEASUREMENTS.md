# Measurements

Same source, two runtimes: this example's web build in Chrome (Pretext measuring with Chrome's
Canvas, V8) and the iOS build in the brownfield catalog (Pretext measuring through
`@bake-native/octane`, Hermes). Numbers are taken only while the machine's 1-minute load average is
under 15; the load is written next to each run.

## Chrome 154 (web build), 2026-11-28

Mac16,10, Chrome 154.0.8037.95 driven by Playwright, viewport 393×852 @3x.
Load average before / after: 9.05 / 8.72.

| | Chrome |
| --- | --- |
| First editorial lines on screen (from navigation) | 106 ms |
| Editorial: frame rate / `frame()` (all layout) per frame | 100 fps (display cap) / 0.06 ms avg, 0.2 ms max |
| Editorial: prepare (article + pull quotes) | 50 ms |
| Bubbles: relayout of every bubble on a width change (8 bubbles, shrink-wrap search) | ≤ 0.1 ms (timer resolution) |
| 10k chat: prepare 10,000 messages | 0.04 s |
| 10k chat: every height again on a resize | 0.5–0.9 ms |
| 10k chat: programmatic scroll, 60 px per frame for 4 s | 100 fps, 0 frames over 20 ms |
| Pretext line counts vs the engine's own wrap | lines match / heights match |
| JS heap (editorial / after 10k chat) | 3.6 MB / 26.7 MB |
| Renderer RSS (editorial / after 10k chat) | 181 MB / 231 MB |
| Reference: chenglou.me/pretext/editorial-engine/ in the same Chrome | first lines 608 ms (network), 100 fps, heap 3.5 MB, renderer RSS 160 MB |

`performance.now()` in Chrome is coarsened to 0.1 ms, so sub-0.1 ms values read 0.00.

## iOS simulator (brownfield catalog), 2026-11-28

iPhone Duo simulator, unfolded portrait (669 pt wide). Release host unless marked Debug
(the Debug host has the performance monitor: `-BakePerfMonitor 1`, core built with
`perf-monitor`). A simulator on the Mac, not a device. The 1-minute load average went from 5.7
to 30 during the slot (other lanes building); values marked † were taken above 15 and are not
valid performance numbers, only an indication.

| | iOS | Chrome (above) |
| --- | --- | --- |
| Editorial: first frame after the app module starts | 62 ms | – |
| Editorial: `frame()` (all layout) per frame, in JS | 0.09 ms avg, 0.2 ms max | 0.06 ms avg, 0.2 ms max |
| Editorial: prepare | 44 ms | 50 ms |
| Editorial: screen updates | capped at 15 Hz then; uncapped since, 60 Hz on the iPhone 17 Pro simulator (see below) | 100 Hz |
| Bubbles: relayout of every bubble on a width change | 0.07 ms | ≤ 0.1 ms |
| Bubbles: prepare (8 messages) | 4.0 ms (Debug host: 25.5 ms) | – |
| 10k chat: prepare 10,000 messages | 0.31 s † (Debug: 0.29 s) | 0.04 s |
| 10k chat: every height again on a width change | 12.4 ms † | 0.5–0.9 ms |
| 10k chat: scroll (Debug overlay while scrolling) | main work per frame p50 0.75 ms, p95 2.03 ms; commit 0.79 ms; JS 2.99 ms † | 100 fps, 0 frames over 20 ms |
| Pretext line counts vs the engine's own wrap | lines match / heights match (English, Korean, emoji) | match |
| Memory: phys_footprint (Editorial / 10k chat / after scrolling) | 62 MB / 77 MB / 112 MB (peak 208 MB) | – |
| Memory: Hermes heap (Debug, 10k chat after scrolling) | 37.8 MB of 44 MB | JS heap 26.7 MB |

The memory figures do not compare one to one: iOS is the whole app process's phys_footprint
(`footprint <pid>`), Chrome is the page's renderer process RSS (181–231 MB) and does not count
the browser and GPU processes. Hermes is an interpreter here: pure computation is several times
slower than V8 (10k prepare 0.31 s vs 0.04 s, 10k relayout 12 ms vs ~1 ms), while each frame's
layout stays well under a millisecond on both.

## Editorial without a cap (2026-11-28)

The editorial stage used to commit at most 15 times a second on native: uncapped, the screen did
not update at all. The cost was not the text. Each orb has a `box-shadow` with a 60 px blur; the
core snaps boxes to device pixels, so an orb moving on fractional positions changes size by one
device pixel every few frames, and the Apple hosts drew the whole blurred shadow bitmap again
(Core Image) at each change. A commit that only moved the orbs (3–6 `Update` records, no text)
took 45–166 ms on the iOS simulator at 3x. The hosts now stretch the drawn shadow over that one
pixel and draw it exactly again off main once the size holds still, and the core holds
`requestAnimationFrame` until the host took the previous frame (no frames queue behind a busy
main thread). Release hosts, Editorial running, 5 s windows of `notifyutil -p
com.bakenative.perf.dump` (`-BakePerf 1`):

| | before | after |
| --- | --- | --- |
| iOS simulator (iPhone 17 Pro, 16 lines, load 4–8): main time per commit | 92.7 ms avg, 166 ms max | 0.29–0.48 ms avg, 3.5 ms max |
| iOS simulator: screen updates | 14 Hz (blank before the core held rAF) | 60 Hz, one commit per refresh |
| macOS (669×900 window, 48 lines, 1x 100 Hz display, load 5–9): main time per commit | 2.9 ms avg, 12.9 ms max | 0.7 ms avg, 5.6 ms max |
| macOS: commits applied per refresh | 285 refreshes applied 511 commits (up to 3 per refresh) | one per refresh |

A frame where every line span's text changes (a test build that appends a character to every
line on every other frame; not this example's normal load): iOS simulator 12.8 spans per commit,
1.2 ms of main time per frame including the text bitmaps (they are drawn on all cores); macOS 45
spans per commit, 2.1 ms.
