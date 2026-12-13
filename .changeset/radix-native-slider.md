---
'@bake-native/react': minor
---

Native Radix Slider: `@radix-ui/react-slider` builds for native targets, so shadcn's Slider runs as the CLI wrote it, with its pointer drag (pointer capture), keys and ARIA values as published. A thumb's size is read from its element after each render (no ResizeObserver), and its wrapper is placed with the values the published `calc()` and `var()` resolve to. Native targets submit no forms: `name` and `form` on Slider and `name` on a Thumb throw instead of doing nothing.
