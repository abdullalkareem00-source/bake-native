---
"@bake-native/core": patch
---

`bake release check <bundle folder> --against <package>` also checks that the folder is one build's: each file `manifest.json` lists (app.hbc, app.baked, app.css) is there with the SHA-256 it records, and app.baked was baked from this app.hbc. An OTA folder with a replaced app.hbc and an old app.baked no longer passes the gate. The device never showed such a snapshot, but it lost the first screen.
