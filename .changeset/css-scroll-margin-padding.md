---
'@bake-native/core': patch
---

Implement CSS `scroll-margin-*` and `scroll-padding-*` (including logical `block`/`inline` shorthands with RTL flipping) in `bake-css` and `bake-core`, and implement `Element.prototype.scrollIntoView()` honoring them across all native hosts.
