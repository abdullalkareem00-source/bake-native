---
'@bake-native/core': patch
---

The native style engine knows `border-collapse` and `caption-side` (inherited keywords, as in Chromium), and the user-agent sheet gives table cells Chromium's `padding: 1px` and `vertical-align: middle` (from `thead` / `tbody` / `tfoot`, inherited by rows and cells).
