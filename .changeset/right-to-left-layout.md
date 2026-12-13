---
"@bake-native/core": minor
---

Right-to-left layout on iOS and macOS (and the web): `direction: rtl` and `dir="rtl"` lay out flex rows, grid columns, block flow, out-of-flow boxes and text from the right, as Chromium does. Inline-logical properties (`margin-inline-start`, `padding-inline`, `inset-inline-end`, `border-inline-start`, logical radii) follow each element's own direction, `:dir(ltr | rtl)` matches the `dir` attribute chain (`<html dir>` included), paragraphs are shaped with their base direction, mixed-direction lines are reordered with the Unicode bidi algorithm, and a right-to-left scroll container starts at its right end. `unicode-bidi: isolate` is accepted. On Android and Windows, `direction: rtl` (`css-direction`) and `dir="rtl"` (`attribute-value-target`) stay build errors until their text backends shape right-to-left paragraphs; `dir="auto"` and other `unicode-bidi` values (`css-unicode-bidi`) fail the build on every target.
