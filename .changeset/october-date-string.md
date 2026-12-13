---
"@bake-native/core": patch
---

`Date.prototype.toString()` and `toDateString()` print `Oct` for October again on the native runtime. They printed `Bake` since the rename.
