---
'@bake-native/core': minor
---

A `<select>` the author styles now hands its host the selected option's label through `set_text`. It comes with the select's font and color, and with insets that center one line in the content box, where Chromium draws it. The core sends the label again when the value, the options or the appearance change. On Android such a select draws that label over the author's box and keeps its spinner, invisible, so a tap still opens the picker. A select the platform draws gets no text.
