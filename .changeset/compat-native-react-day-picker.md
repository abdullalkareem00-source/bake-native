---
'@bake-native/react': patch
---

Add native `react-day-picker` 10.x compat adapter (`packages/react/compat/react-day-picker.js`) supporting `single`/`multiple`/`range` modes, multi-month grids, disabled/hidden matchers, custom components and keyboard navigation with fail-closed validation so unmodified shadcn/ui `calendar.tsx` builds and runs across all 5 targets (50/52).
