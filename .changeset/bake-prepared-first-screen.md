---
"@bake-native/core": patch
---

Bake the first screen before running refs or effects so apps can read native values in effects after launch. A failed first render still stops the build and reports its cause.
