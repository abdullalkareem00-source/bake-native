---
"@bake-native/core": patch
---

Native bundles carry the element API's host glue and the Popover API (`showPopover`, `hidePopover`, `togglePopover`) only when the app uses them: about 1.4 KB less app.hbc in an app that does not.
