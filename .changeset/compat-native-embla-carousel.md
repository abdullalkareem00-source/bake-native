---
'@bake-native/core': patch
'@bake-native/react': patch
---

Add native `embla-carousel-react` 8.x compat adapter (`packages/react/compat/embla-carousel-react.js`) and allow `aria-roledescription` on native targets so unmodified shadcn/ui `carousel.tsx` builds and runs across all 5 targets (49/52).
