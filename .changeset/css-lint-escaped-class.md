---
"@bake-native/core": patch
---

The native CSS check no longer reads an escaped character in a class name as selector syntax: a Tailwind class such as `[&>[data-slot]:not(:has(~[data-slot]))]:rounded-r-lg` was reported as `:has` even with `:has()` under `css.webOnly`.
