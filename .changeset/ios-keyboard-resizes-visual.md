---
"@bake-native/core": patch
---

On iOS the soft keyboard no longer pushes a Dialog or Sheet up when it does not cover the focused field: as in Chromium, it shrinks only the visual viewport. A covered field is panned just into view, a drag brings the rest of the Dialog above the keyboard (also under a modal's scroll lock), and the page behind a modal keeps its place when the keyboard goes down.
