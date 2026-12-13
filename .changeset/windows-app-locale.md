---
"@bake-native/core": patch
---

Windows opens the first screen for the app's resolved locale. Use `setLocale(tag)` to save a language for the next launch and `setLocale(null)` to follow the preferred Windows languages again. Builds for Windows still reject right-to-left locales.
