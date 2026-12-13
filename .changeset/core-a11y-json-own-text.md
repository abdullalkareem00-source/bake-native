---
'@bake-native/core': patch
---

`bake_doc_a11y_json` shows an element's own text (`<p>Weekly summary</p>`, `<span role="status">Enabled</span>`) as a static text child named by the text, as Chromium's tree does, also where the element's role takes its name from the author only.
