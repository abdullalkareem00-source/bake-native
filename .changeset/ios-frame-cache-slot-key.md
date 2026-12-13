---
"@bake-native/core": patch
---

On iOS, each file in the on-device first-screen cache now also carries its slot key in the header (bytes 72–79 of the `.baked` v4 header). The key hashes the bundle, viewport, scale, safe area and text size, and a hit compares it along with the viewport. A file whose header does not match its slot, for example one copied or written for another slot, is deleted and treated as a miss. A miss is one failed `open`: on the simulator about 60 µs for a launch's first lookup and about 10 µs after that, and the launch then draws the bundle's baked snapshot. Caches written by earlier versions are not read (format `v4rs3`).
