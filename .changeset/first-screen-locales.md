---
"@bake-native/core": minor
---

Add `locales` to `bake.config.ts`, and `locale()` / `dir()` from `@bake-native/core`. `bake build --bake` bakes a first screen per locale (`app.baked` for the default, `app.<tag>.baked` for each other one; `manifest.json` `locales` and `frames`). The core picks one locale per launch, before the first render, from the user's preferred languages, and iOS, macOS, and Android open that locale's first screen and never another language's. On the web, `locale()` resolves `navigator.languages` the same way. `setLocale(tag)` saves the app's own choice, which the next launch resolves before the device's languages. Windows opens the default locale's first screen and rejects a right-to-left locale in config.
