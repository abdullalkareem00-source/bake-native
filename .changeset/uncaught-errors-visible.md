---
'@bake-native/core': patch
---

iOS: an error a timer, `requestAnimationFrame`, a microtask, a promise or a `fetch` callback throws, and one thrown while the bundle runs, is no longer swallowed. The Hermes bridge reports it as `Uncaught …` through the console. `BakeNativeRootView` logs it, passes it to the new `onUncaughtError` hook and, when `showsUncaughtErrors` is on (by default in Debug builds), shows it in a red panel at the top of the screen. Before, an app whose effect threw (the Brownfield registry-modules row, whose app modules this host does not link) went blank and said nothing.
