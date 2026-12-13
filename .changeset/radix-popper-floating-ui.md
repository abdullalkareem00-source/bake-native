---
'@bake-native/react': patch
---

Radix Popper content (shadcn Popover, Tooltip, Hover Card) on native targets is now placed by `@floating-ui/core` itself, with the same middleware chain Radix runs on the web, so it takes the same side, align, position, available size, arrow and transform origin as Chromium. The previous hand-written placement flipped before shifting, never tried the opposite align and clamped the arrow differently.
