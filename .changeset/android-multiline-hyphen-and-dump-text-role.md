---
'@bake-native/core': patch
---

Align Android multi-line text baselines and explicit intra-word hyphen line breaks with Chromium, apply `setText` style and content-box insets on Android `BakeTextInput`, and report `"role": "text"` + `"lines"` in `layout_dump_json` for HTML elements whose only children are `data-bake-text` runs.
