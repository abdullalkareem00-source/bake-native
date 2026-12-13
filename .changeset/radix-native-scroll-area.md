---
'@bake-native/react': minor
---

Native Radix ScrollArea: `@radix-ui/react-scroll-area` builds for native targets, so shadcn's ScrollArea runs as the CLI wrote it, with its own scrollbars (types `hover`, `scroll`, `auto` and `always`), the thumb drag, a press on the track and the wheel over a scrollbar as published. Sizes are read when the boxes are laid out at a new size instead of on a ResizeObserver, and the native scroll views draw no scrollbar of their own (the published `<style>` hides the browser's). iOS has no wheel: a touch scrolls the viewport itself.
