---
"@bake-native/core": patch
---

Native modules on iOS, macOS and the Rust hosts read an object property whose value is `undefined` as a missing field, as the web does, and take a record without its optional `unknown` field (`x?: unknown`), as the web and Android do.
