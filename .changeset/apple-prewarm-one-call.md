---
"@bake-native/core": patch
---

On iOS and macOS, prewarming is one call: `let cancel = BakeNativeBundle.prewarm(bundle)`, and `cancel()` only if the screen will not open after all (it releases only what that call prepared; ignoring the result keeps the prewarm). The first call of a process also warms what the first BakeNative screen used to load on the main thread when it opened: CoreText, Core Image's blur for box shadows, the bundle's files and fonts, and the native controls' sizes. Right after an install, a screen with a box shadow showed its first frame in about 0.13 s instead of 0.4 s on a simulator. A root with a first screen now runs `app.hbc` only after that first screen's frame is committed. `BakeNativePrewarm`, its levels, environments and options, `cancelPrewarm`, `pushedScreen` and `LaunchMetrics.prewarm` are no longer public API.
