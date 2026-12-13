---
'@bake-native/core': patch
---

- Apply CSS `order` when syncing flex and grid children to layout in `bake-core` (fixing `order-first` / `order-last` / `order-*` across all 5 platforms).
- Resolve percentage inline `translateX` / `translateY` transforms against the element's laid-out border box in `bake-core` (fixing Radix Slider thumb centering and any inline `%` translate).
- Apply CSS `text-transform` when computing accessible names in `bake-core` to match Chromium's AXTree.
- Add ARIA `role="menubar"` support (`AxRole::MenuBar`, `native-support.json`, `a11y.ts`).
