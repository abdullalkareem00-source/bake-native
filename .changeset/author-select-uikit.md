---
'@bake-native/core': minor
---

On iOS, a `<select>` the author styles (`appearance: none`, as shadcn's NativeSelect) now draws the selected option's label as text over the author's box, in the select's font and color, where Chromium draws it. The menu button stays: it draws no title, chevron or fill, and a tap still opens the picker. VoiceOver reads the select once, with the selected option as its value. The core now sends a select's payload before its label, so the host knows the select is the author's before the label comes; before, the first label was lost. Such a select's width rounds its widest label up to a device pixel, as Chromium does (116.67 at 3x, not 117).
