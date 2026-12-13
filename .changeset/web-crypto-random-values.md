---
"@bake-native/core": minor
---

Native targets have `crypto.randomUUID()` and `crypto.getRandomValues()`, with bytes from the operating system's secure random source (`arc4random_buf` on iOS, macOS and Android, `BCryptGenRandom` on Windows) and the web's errors (`QuotaExceededError` above 65536 bytes, `TypeMismatchError` for float arrays). `crypto` was a build error before; `crypto.subtle` still is (`global-crypto-subtle`). A first-render call fails the bake with its place. A bundle that names `crypto` requires the runtime global (`requires.globals`), so a runtime without it refuses the bundle instead of failing at the call.
