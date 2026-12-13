---
"@bake-native/core": patch
---

On iOS, text is measured the way Chromium measures it: its width is the shaped advance (to 1/64 of a device pixel) and `line-height: normal` is the font's ascent, descent and line gap each rounded to a device pixel. Before, iOS rounded each text's width up to a whole point and added one, and its line height up to a whole point, so inline text such as a badge or a button label came out up to 1.3 pt wider and text lines up to 0.67 pt taller than on the web.
