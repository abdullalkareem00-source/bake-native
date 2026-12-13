---
'@bake-native/core': patch
---

On Windows a text that fits on one line measures its whole advance, trailing spaces included, so a text run's space before the next run counts (Chromium places "accent" in `Outer bold <Text>accent</Text>` 73.1875px from the line start).
