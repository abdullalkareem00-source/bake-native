---
'@bake-native/core': minor
---

An `<input>` or `<textarea>` now draws its text, placeholder and caret inside its content box, after its border and padding, in its own font, weight, color and `text-align`, as Chromium does. The core sends a text field its text style and content-box insets with `set_text` (an empty text: the value still comes with `set_control`). On iOS the text field and text view lay their text out in that box (the caret sat at the field's border before, in a 17pt system font). Android's text field does not read them yet.
