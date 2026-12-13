---
'@bake-native/core': minor
---

Native targets resolve CSS anchor positioning after layout, as Chromium does, instead of using the fallbacks: `anchor()` in `top` / `right` / `bottom` / `left` (also in `calc()`), `anchor-size()` in the sizes, and `position-try-fallbacks: flip-block | flip-inline` (tried in order when the base placement overflows the containing block). An anchored box follows its anchor when the anchor's scroll container scrolls, so Radix Popover, Tooltip and Hover Card content and anchored popups stay attached to their trigger.
