---
'@bake-native/core': patch
'@bake-native/react': patch
---

- Follow WAI-ARIA AccName 1.2 for `aria-labelledby` referencing `aria-hidden="true"` targets and fall through empty `node.text` to descendant text (fixing Command group names and Accordion heading names).
- Add first-class `Tag::Kbd` (`<kbd>`) in `bake-core` and `@bake-native/core/signal/style-keys`.
- Remove fabricated `data-active` attribute from `@bake-native/react`'s `roving-focus` adapter to match published `@radix-ui/react-roving-focus` (fixing active tab background parity with Chromium).
