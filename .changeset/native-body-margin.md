---
'@bake-native/core': minor
---

Native pages are laid out inside `body`'s margin, as in Chromium: the user agent's 8px unless a stylesheet sets it (`body { margin: 0 }`, Tailwind's preflight). An app without a reset now has the same 8px inset on native that it has on the web; apps that reset `body`'s margin are unchanged. Fixed and top-layer boxes (a Modal, a Dialog) stay at the viewport's origin.
