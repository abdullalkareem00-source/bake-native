---
"@bake-native/core": patch
---

On iOS and macOS, a variable `@font-face` font (Geist, Inter and other shipped fonts) draws at its `font-weight` again. Each weight used to draw at the font's default instance (400), in the build-time snapshot and after hydration alike. The host looked for the weight axis by its display name ("Weight" in these fonts) instead of its `wght` tag. Android and Windows were not affected.
