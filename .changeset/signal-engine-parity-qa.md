---
"@bake-native/core": patch
"@bake-native/react": patch
---

Align Signal Engine layout, styling, accessibility, overlay, and event dispatch behavior across iOS and Android hosts:
- Forward inline CSS `env()`, `calc()`, `min()`, `max()`, `clamp()`, and `var()` functions to the native CSS engine and resolve `env(safe-area-inset-*)`, `aspect-ratio`, `grid-template-columns` (`minmax(0, 1fr)`), `margin: auto`, and unbreakable word min-content text widths.
- Wire accessibility roles (including native radio, menu item, and modal attributes), focus management, `background-image` tiling on text/view nodes, root scroll locking, and full-screen overlay scrims across portrait and landscape orientations.
- Defer `onLayout`, `aria-modal` auto-focus, and popover `toggle` synthetic events to microtasks so commit listener activation and effect cleanup run without re-entrancy.
