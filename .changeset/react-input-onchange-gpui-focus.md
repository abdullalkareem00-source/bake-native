---
"@bake-native/react": patch
---

Invoke React `onChange` on native `input` events for text controls (deduplicating unchanged blur `change` events), keep GPUI's window `FocusHandle` attached when JS programmatically focuses a text input, and honor `text-align` and `font-weight` in GPUI text input controls.
