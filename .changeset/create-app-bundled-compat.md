---
"@bake-native/core": patch
---

`create-bake-app` starts again: the toolchain files `compat.ts` reads at import time (the batch contract and what the runtime provides) are read only by the code that uses them, so a tool that bundles part of the core no longer looks for them next to itself.
