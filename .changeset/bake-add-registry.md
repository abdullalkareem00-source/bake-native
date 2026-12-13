---
"@bake-native/core": minor
---

`bake add`, `bake diff`, `bake upgrade` and `bake remove`: copy native modules (spec and implementations) from a registry into `native/<name>/`, locked in `bake-modules.json`, and merge registry updates three ways without overwriting your edits. `bake create` starts with clipboard, linking, share and haptics; `bake native new <Name> --spec` scaffolds a module of your own; `bake.config.ts` takes `registries` (with request headers for private ones).
