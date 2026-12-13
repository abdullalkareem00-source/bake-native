---
"@bake-native/core": patch
---

The on-device first-screen cache on iOS and Android now keys each slot by language and region too. Before, after the device language (or the app's own language) changed, the next launch showed the first screen once in the old language. iOS uses the first preferred language and the current locale; Android uses the default locale. Both are in the file name, and on iOS also in the header's slot key. A screen cached in another language is a miss, and that launch caches the screen in the new language. Caches written by earlier versions are not read (iOS format `v4rs6`, Android `v4rs3`).
