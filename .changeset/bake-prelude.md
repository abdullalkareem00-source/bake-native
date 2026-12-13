---
"@bake-native/core": patch
---

An app bundle no longer carries the checks that refuse runtime values in a baked first screen (about 4 KB of app.hbc): `bake build --bake` and `bake snap` run them before the bundle instead.
