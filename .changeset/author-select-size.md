---
'@bake-native/core': minor
---

A `<select>` the author styles (`appearance: none`, or an author background or border) is now as wide as its widest option label, rounded up, plus its padding and border, as in Chromium. Before, it was the platform control's fixed 140×34. For example, shadcn's NativeSelect with "Banana split long" in 14px Bake Parity Sans is 158 wide on every platform. Without an author height it is one line of its font tall.

Hosts receive such a select's payload with the new `BAKE_CUSTOM_TYPE_AUTHOR_CONTROL` (7) type in `set_custom_payload`, and receive it again when the select's appearance changes. A host draws that select's label as plain text over the author's box. The desktop host draws a closed select's selected option label instead of its value. A select the platform draws keeps the host's control size and the `BAKE_CUSTOM_TYPE_CONTROL` type.
