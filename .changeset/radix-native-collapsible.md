---
'@bake-native/react': minor
'@bake-native/core': patch
---

Native Radix Collapsible: `@radix-ui/react-collapsible` builds for native targets, so shadcn's Collapsible runs as the CLI wrote it. The content measures its box after each render and publishes `--radix-collapsible-content-height` / `-width` as the published content does; a content open at mount does not play its open animation. On every native target, the `hidden` attribute now reaches the core (so `[hidden]` hides the element, as on the web), and inline `animation-*` and `transition-*` longhands in a `style` prop are applied instead of dropped.
