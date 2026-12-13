---
"@bake-native/core": patch
---

An inline text element with vertical padding or border (a `<span>` with `border: 4px solid` or `padding: 4px 8px` in a block) is laid out as in Chromium on native targets: its box is the font's content area plus the padding and border, starting `floor(half-leading) - padding-top - border-top` above the content (for example 32px tall, 4px above the line, instead of 34px at the line's top), and the line keeps its line-height instead of growing by the padding and border. The text stays where it was.
