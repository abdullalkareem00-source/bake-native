---
"@bake-native/core": minor
---

Native module specs take tagged unions: `export type E = { type: 'a'; x: Int } | { type: 'b' }` as a parameter, return value, record field, array element or event value. Swift gets an enum with associated values, Kotlin a sealed interface, Rust an enum (`js_union!`), the web the TypeScript union; values cross as one object, the tag and the case's fields. A union without exactly one shared literal tag, or with a duplicate tag value, is refused with the line.
