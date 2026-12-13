---
"@bake-native/core": patch
---

`bake aot --direct` lists every inline `transform` / `opacity` value in `src/**/*.tsrx` and whether its changes can take the direct path: a signal binding can, any other dynamic value re-renders and goes through the batch, with the signal binding that would take it direct. A report only; it never fails the check.
