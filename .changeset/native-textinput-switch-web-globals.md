---
"@bake-native/core": patch
"@bake-native/react": patch
---

Install `URL`, `URLSearchParams`, `Headers`, `AbortController`, and other `web-fetch` globals on Signal Engine hosts even when native `fetch` is already present (preserving native `fetch`), and wire `@bake-native/react` `TextInput` (`onChangeText`, `onSubmitEditing`, `onChange`, keyboard/return-key props) and `Switch` (`checked`, `onValueChange`) to native `input`, `submit`, and `change` events.
