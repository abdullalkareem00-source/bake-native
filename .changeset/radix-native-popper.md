---
"@bake-native/react": minor
---

React on native targets: `@bake-native/react` stands in for Radix's Popper, Tooltip and HoverCard, so shadcn/ui's Popover, Tooltip and Hover Card run as the CLI writes them. Anchored content is shown in the top layer next to its anchor (`anchor-name`, `position-anchor`, `anchor()` insets), placed as Floating UI places it (side, `sideOffset`, `align`, `alignOffset`, flip and shift with `collisionPadding`, the arrow), with Radix's `data-side`, `data-align` and `--radix-popper-*` variables; a press outside or Escape closes it through its DismissableLayer. `collisionBoundary`, `hideWhenDetached`, `updatePositionStrategy: 'always'` and `virtualRef` throw on native targets instead of being ignored.
