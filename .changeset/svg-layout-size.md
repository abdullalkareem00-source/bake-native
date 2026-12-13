---
"@bake-native/core": patch
---

Inline SVG is laid out in its unsnapped box, as Chromium does: the viewBox, `preserveAspectRatio` and percentages use the layout size (for example 308 x 92.390625 for a `width: 100%; height: auto` chart of 600:180), and the content is drawn unscaled at the pixel-snapped position and clipped to the snapped box. Laid out in the snapped 308 x 92 box, the meet scale came from the height and the content moved up to 0.65 px sideways, which showed on every bar edge of such a chart.
