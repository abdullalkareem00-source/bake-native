---
"@bake-native/core": minor
---

Upgrade Signal Engine `fetch()` with full WHATWG `Headers`, `AbortSignal`, and real-time streaming `response.body` (`getReader()` / async iteration) backed by `native.HttpStream`, and implement `HttpStream` + request/response HTTP header forwarding on iOS (`BakeUIKitHost`) and Android (`BakeViewHost`).
