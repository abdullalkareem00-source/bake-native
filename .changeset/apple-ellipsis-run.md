---
"@bake-native/core": patch
---

iOS and macOS draw the ellipsis `text-overflow: ellipsis` and `-webkit-line-clamp` insert as Chromium does: shaped on its own, with the font's own glyph and advance, instead of as a "…" of the text before it. A face with a Latin-specific form (Noto Sans CJK and its subsets) drew a wider baseline "…" where Chromium draws its centred "⋯", and reserved its width for the cut.
