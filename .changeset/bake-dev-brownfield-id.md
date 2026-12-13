---
"@bake-native/core": patch
---

`bake dev --target ios` defaults `--bundle-id` to the repository's Brownfield example, now `com.bakenative.examples.brownfield`. Its home has a React tab and an Octane tab, and each screen's bundle carries its own renderer. Pass `--bundle-id` for any other host app.
