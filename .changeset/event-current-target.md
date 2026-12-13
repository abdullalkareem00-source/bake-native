---
"@bake-native/core": patch
---

Input, change, scroll and submit handlers on native targets get `event.currentTarget`, as on the web: while the handler runs it is the element the event happened on (the same fields as `event.target`), and it is null once dispatch is over. React and Octane code that reads `e.currentTarget.value` or `e.currentTarget.scrollTop` no longer throws on iOS, Android, macOS and Windows.
