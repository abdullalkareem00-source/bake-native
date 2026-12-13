---
"@bake-native/core": minor
"@bake-native/react": minor
---

`bake dev` now hot-updates the running app without losing component state: web targets run Vite's dev server with React Fast Refresh and Octane HMR behind a fail-closed gate, and native hosts (Windows/macOS GPUI, iOS UIKit, Android) connect over a local TCP control channel to apply keyed CSS updates, Hermes bytecode module patches (React Fast Refresh and Octane HMR), and in-process soft reloads.
