---
"@bake-native/core": patch
---

The on-device first-screen cache on iOS and Android is now written again when the first commit adopts a cached screen but differs from it. This covers the same structure and text with other classes, styles or attributes (a text difference remounts and was already cached). Before, such a screen stayed in the cache and showed again at every launch until JavaScript corrected it.
