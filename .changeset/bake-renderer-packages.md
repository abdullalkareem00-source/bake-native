---
"@bake-native/core": minor
"@bake-native/react": minor
"@bake-native/octane": minor
"@bake-native/screens": minor
---

Build React apps with `@bake-native/react` and keep existing Octane apps on `@bake-native/octane`. Both adapters use the shared `bake` CLI and native runtime from `@bake-native/core`. Configure fonts in `bake.config.ts` and import app APIs from the adapter root. Universal UI and SwiftUI keep their dedicated entry points. React apps can render long, fixed-height lists with `List` from the adapter root.

Native React builds reject an initial screen containing only asynchronously decoded images or content hidden behind an opaque viewport cover.

React swaps adjacent groups of keyed siblings by moving the smaller group, preserving native views and focus during list reorders.

Rebuild native bundles with `bake build` when upgrading the host. Host protocol 4 uses `.baked` first-frame artifacts and rejects bundles built for older protocols.
