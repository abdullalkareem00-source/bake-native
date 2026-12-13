---
"@bake-native/core": patch
---

`bake.config.ts` takes `direct`: `false` turns direct updates off for the app, `{ exclude: ['src/legacy/**'] }` for the matching files. On by default.
