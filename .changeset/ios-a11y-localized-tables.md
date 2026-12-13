---
"@bake-native/core": patch
---

iOS: VoiceOver reads the words UIKit has no trait for (radio button, menu item, "2 of 3", expanded / collapsed, the `aria-haspopup` hints) in the user's language (English and Korean), and a `grid` or `table` is a data table VoiceOver moves through by row and column. On every Apple target a cell that holds elements (a calendar day's button) is a container of them.
