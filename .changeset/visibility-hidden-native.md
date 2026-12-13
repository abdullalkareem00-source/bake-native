---
'@bake-native/core': minor
---

`visibility: hidden` now hides a box on native targets, as Chromium does: the box paints no background, border, shadow or text, keeps its place in the layout, and a descendant with `visibility: visible` still paints. An image, field, control or other platform-drawn view in a hidden box is not drawn at all. Before, only hit testing and accessibility honored it, so a popover mounted hidden and placed in a later commit (`@floating-ui/core`'s `computePosition` resolves in a microtask, as in examples/element-api) could show for a frame at (0,0) before it jumped into place.
