---
'@bake-native/react': minor
---

Native Radix NavigationMenu: `@radix-ui/react-navigation-menu` builds for native targets, so shadcn's NavigationMenu runs as the CLI wrote it, with or without its Viewport. A Link's `onSelect` gets a plain `navigationMenu.linkSelect` event and the Link closes the menu through React context (no CustomEvent). The List's track renders the Indicator (no portal). The Viewport and the Indicator read their boxes after each render and on a viewport resize (no ResizeObserver). The content's Links and Triggers are its tab order. A press outside an open menu does not close it on native targets, and `onPointerDownOutside`, `onFocusOutside` and `onInteractOutside` on Content throw instead of never firing.
