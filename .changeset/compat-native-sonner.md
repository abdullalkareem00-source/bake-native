---
'@bake-native/react': patch
---

Add native `sonner` 2.x (`packages/react/compat/sonner.js`) and `next-themes` 0.x (`packages/react/compat/next-themes.js`) compat adapters so unmodified shadcn/ui `sonner.tsx` builds and runs across all 5 targets while keeping the idle first screen at zero extra visible boxes and zero layout shift (51/52).
