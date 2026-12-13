---
"@bake-native/core": patch
---

iOS: a screen whose chrome changes after its first layout (a large-title navigation bar that adds its inset a layout pass later, as on iPhone Duo) opens from its cached first screen again. The cache stored the first commit under the launch's viewport while the commit was laid out at the later one, so the file was never used and every open mounted from JS with blank frames. The file now goes under the viewport it was committed at, and the launch waits for the view to reach a cached viewport within the same run loop turn before it opens without one; a frame cached at another viewport is never shown.
