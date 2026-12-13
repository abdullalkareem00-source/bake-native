---
'@bake-native/core': patch
---

A `<fieldset>` the native hosts cannot draw as Chromium does fails closed: after each commit the signal driver throws `BakeNative fail-closed: <fieldset> …` for a `groove` / `ridge` / `inset` / `outset` / `double` border (the user-agent fieldset border is `2px groove`; the hosts draw solid) and for a background, border, box-shadow or outline under a rendered `<legend>` (Chromium paints that box from the legend's middle and cuts the top border behind it). The core reports the reason as `computedStyle(node, '-bake-unsupported')`.
