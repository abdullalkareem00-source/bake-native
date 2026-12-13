---
"@bake-native/core": patch
---

On iOS, `native.Share.share()` no longer crashes when the share sheet reports its result twice: the promise settles on the first report.
