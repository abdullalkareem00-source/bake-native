---
'@bake-native/core': minor
---

Hosts can give the core their font's metrics through a new optional `font_metrics` field in `bake_host`, the font's rounded ascent, descent and `line-height: normal`. With them the core places inline text as Chromium does:
- an inline box's rect is its content area;
- text sits on its baseline in flex and paragraph rows;
- every line includes its block's strut, a box in the block's own font and line height.

For example, a 12px `<span>` in a 16px block now sits 5px down a 24px line, as in Chromium; before, it was 17px tall at the top. The Windows and desktop host reports metrics from bake-text. Hosts that leave the field `NULL` keep the old placement by line height.
