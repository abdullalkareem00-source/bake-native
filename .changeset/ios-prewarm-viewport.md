---
"@bake-native/core": patch
---

On iOS, the first `BakeNativeBundle.prewarm` of a new process now prepares the screen at the size it really opens at. Without an `environment`, it takes the size an earlier launch cached the screen's first frame at, or else the size below the navigation bar as the bar is now (a large title included, or under the bars for an edge-to-edge screen). Before, it assumed a standard 44 pt bar, missed the frame cache under a large title and prepared nothing. `BakeNativePrewarm.Environment.pushedScreen(on:options:)` gives that size for another navigation controller.
