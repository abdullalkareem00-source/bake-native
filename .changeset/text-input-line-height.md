---
'@bake-native/core': patch
---

A text input with `line-height: normal` is one line of its font tall, measured by the host as a text's line is (it was 1.25em): an input with 14px text, 4px padding and a 1px border is 30px tall, as in Chromium (it was 28px).
