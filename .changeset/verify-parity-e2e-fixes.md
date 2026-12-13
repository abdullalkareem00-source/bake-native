---
"@bake-native/core": patch
"@bake-native/react": patch
---

Fix direct `HttpStream.open` binary chunk forwarding in `signal-fetch.js` when not initiated by `fetch()`, resolve realpath roots in `bake dev` web HMR so symlinked project directories trigger hot updates on macOS, and allow `undefined` values for known optional keys in `accessibilityState` validation while keeping unknown keys and non-boolean values fail-closed.
