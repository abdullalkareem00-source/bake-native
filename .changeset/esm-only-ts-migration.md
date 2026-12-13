---
"@bake-native/core": patch
"@bake-native/react": patch
"@bake-native/octane": patch
"@bake-native/toolchain-darwin-arm64": patch
"@bake-native/toolchain-darwin-x64": patch
"@bake-native/toolchain-linux-x64": patch
"@bake-native/toolchain-win32-x64": patch
---

Convert all internal `.mjs` sources to `.ts`, make all workspace manifests and `tsdown` build outputs pure ESM `.js` (keeping the IIFE transform at the Hermes boundary), upgrade TypeScript to 7 with `tsrs`, and add `oxlint`, `oxfmt`, and Nx workspace orchestration.
