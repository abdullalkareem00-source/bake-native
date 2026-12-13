---
'@bake-native/core': patch
---

The core lays out a `<fieldset>` and its rendered legend as Chromium does: the first in-flow `<legend>` child sits at the top of the fieldset, shrunk to fit, outside the fieldset's flex or grid layout (no `gap` after it, its `margin-top` ignored), and the other children are laid out in a content box below it that fills a fixed height. The core has a `legend` element (tag 70; the baked kind table is version 3).
