---
"@bake-native/core": minor
---

Add scheme-based multi-frame baking (`schemes` in `bake.config.ts`, `scheme()`, `schemes()`, and `setLaunchScheme()` in `@bake-native/core`): `bake build` emits a single `app.hbc` alongside per-scheme `BN2B` snapshots (`frames/<scheme>.baked`), default `frame.baked`, and `manifest.json` metadata validated by `bundleFilesCheck`. Native hosts (iOS, Android, GPUI desktop, headless) and web resolve schemes fail-closed (`explicit -> saved -> defaultScheme`), inject `__bnScheme` before Hermes evaluates the bundle, and persist `setLaunchScheme()`.
