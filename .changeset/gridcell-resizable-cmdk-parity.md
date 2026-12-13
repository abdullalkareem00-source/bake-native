---
'@bake-native/core': patch
'@bake-native/react': patch
---

- Compute accessible name from contents for `AxRole::GridCell` in `bake-core` (matching Chromium's AXTree for calendar/grid cells).
- Match published `react-resizable-panels` Panel flex wrapper structure and published `cmdk` sr-only `<label cmdk-label>` structure in `@bake-native/react` compat adapters.
