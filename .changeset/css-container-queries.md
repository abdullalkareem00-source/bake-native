---
'@bake-native/core': patch
---

Implement CSS Container Queries Level 1 (`container`, `container-type`, `container-name`, and `@container` size queries) in `bake-css` and `bake-core` (post-layout container size pass with fail-closed linting on `style()` / `scroll-state()` / unknown features), burning down `examples/react-shadcn` `css.webOnly` from 27 to 23.
