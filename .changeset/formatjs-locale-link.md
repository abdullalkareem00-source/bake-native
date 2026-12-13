---
"@bake-native/core": minor
---

Apps with explicit `locales` in `bake.config.ts` can use FormatJS Hermes Intl extensions on Android, iOS and macOS source builds and in GPUI hosts on macOS arm64 and Windows x64. Bake links the extensions referenced by the bundled code and keeps the four built-in Intl APIs on the OS. An app that uses only those built-ins needs no SDK.

The first build downloads and verifies the prebuilt native SDK and selected locale packs. Later builds reuse the local cache. Rebuild the native host when adding locales or APIs.

On web, the same list selects locale data for dynamic FormatJS polyfills. The CLI downloads and verifies the needed files at build time and caches them under `.bake`. Each module checks the APIs it uses and loads only missing implementations and their required dependencies. Browsers with those APIs fetch no polyfill code.

At runtime, each extension loads its locale data on first access. Resumable Octane event handlers can use the global `Intl` directly without waking `app-main` when the handler otherwise qualifies for QRL extraction.
