---
"@bake-native/core": patch
---

A dialog in the top layer that is only centered (a popover with the user agent's `inset: 0; margin: auto`, as the shadcn Dialog) stays on screen when it opens on a scrolled page. It was treated like a popover anchored to an element and kept at its place for scroll 0, so after a scroll only its backdrop showed (seen on macOS). A popover anchored to an element still scrolls with its anchor.
