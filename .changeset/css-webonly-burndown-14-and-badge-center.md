---
"@bake-native/core": patch
---

Implement CSS `tab-size` (pre/pre-wrap tab stop expansion), empty `clip-path: inset(>=50%)` paint suppression, zero `text-indent: 0`, and `normal` `font-feature-settings` / `font-variation-settings` (strict fail-closed on unsupported values), plus CSS Flexbox §8.3 unsafe centering for overflowing flex text (`<Badge>` vertical parity across all 4 native hosts).
