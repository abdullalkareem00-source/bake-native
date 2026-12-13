---
"@bake-native/core": patch
---

Implement CSS Text 4 `text-wrap` (`wrap`, `nowrap`, `balance`, `pretty`; `stable` fails closed via `css-text-wrap`) in `bake-css`, `bake-core`, and `bake-host-gpui` with zero C ABI changes, matching Blink's <= 6-line balanced bisect and tail orphan avoidance while keeping DOM `node.text` untouched for a11y/`textContent`. Burns down `examples/react-shadcn` `css.webOnly` from 13 to 12 (achieving the `<= 12` target across all 4 native targets).
