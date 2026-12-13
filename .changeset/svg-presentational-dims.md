---
"@bake-native/core": patch
---

Treat HTML/SVG `width` and `height` attributes on `<svg>` and `<img>` elements as zero-specificity presentational hints rather than inline styles, so CSS sizing rules (such as Tailwind `.size-4` and `[&_svg:not([class*='size-'])]:size-4`) override default icon dimensions like Lucide's `width="24" height="24"`.
