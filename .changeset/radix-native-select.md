---
'@bake-native/react': minor
---

Native Radix Select: `@radix-ui/react-select` builds for native targets, so shadcn's Select runs as the CLI wrote it with `position="popper"`. The closed list stays mounted (not shown) so the Value names the selected item, the viewport scrolls with `scrollTo()`, and the press that opened the list selects nothing. `name`, `form` and `autoComplete` (form submission) and `position="item-aligned"` throw on native targets instead of being dropped.
