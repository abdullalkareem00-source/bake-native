---
"@bake-native/core": minor
---

Native targets accept `role="menu|menuitem|listbox|option|grid|gridcell|table|row|cell|columnheader|tooltip"` and `aria-haspopup`, `aria-controls`, `aria-busy`, `aria-orientation` and `aria-activedescendant`, mapped to each platform's accessibility (radios read as radios on iOS, with their place in the group). A modal dialog (`<dialog>` or `role="dialog"` with `aria-modal="true"`) takes the focus when it opens, keeps Tab inside and gives the focus back when it closes.
