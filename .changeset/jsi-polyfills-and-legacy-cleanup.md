---
"@bake-native/core": patch
"@bake-native/react": patch
---

Drop dead legacy BakeBuffer bridge imports from `host-runtime.js`, tighten JSI spec parity in `bake_jsi` (variadic `setTimeout`/`setInterval` args, WebIDL `crypto.getRandomValues` validation, full `DOMException` and `AbortSignal`/`AbortController`), back native `URL` and `URLSearchParams` with the Rust `url` crate (including IDNA/Punycode), eliminate JSON serialization across all JSI boundaries (modules, view commands, fetch headers, screen params, host events, promise settlement, DOM input events, and bootstrap globals) using typed `bake_jsi_value` trees, and support zero-JSON binary `Uint8Array` streaming chunks in `signal-fetch.js`.
