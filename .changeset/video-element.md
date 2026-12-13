---
"@bake-native/core": minor
---

`<video>` is a built-in element on every native target. The core lays it out as Chrome does (the `width` / `height` attributes, then the video's or the poster's natural size, else 300 × 150), draws the poster through the image pipeline until playback starts, applies `object-fit` / `object-position` and rounded corners, and dispatches `loadedmetadata`, `play`, `pause`, `ended`, `timeupdate` and `error`, with `currentTime`, `duration`, `paused` and the video's size on `event.target`. Refs have `play()`, `pause()` and `currentTime`. The platform player decodes and plays: Media Foundation on Windows, MediaPlayer on Android, AVPlayer on iOS and macOS. Supported attributes are `src` (a bundle asset or https:), `poster`, `autoplay`, `muted`, `loop`, `playsInline` and `preload`. `controls`, `<source>` and `<track>` are build errors. The `Video` native view (`@bake-native/core/video`) is removed, and importing it is a build error that points to `<video>`.
