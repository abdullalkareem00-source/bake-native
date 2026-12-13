---
"@bake-native/core": patch
---

Apple hosts present a frame that reaches the main thread just after a display refresh found nothing, at the next refresh, instead of holding it for a refresh that then applies two frames and shows one. On a 100 Hz Mac with 4,800 animated views, refreshes with new content went from about 84% to 98%, with fewer missed refreshes.

The debug perf monitor's `fps` is now the content frame rate (refreshes that showed a new frame), next to `vsync_fps` (refreshes the screen made) and `dropped_frames`; `globalThis.__bakePerfFrames()` gives JS the same numbers on a perf-monitor core.
