---
"@bake-native/core": patch
---

Support `addEventListener('change')` on native element refs. Text fields emit it when a changed value is committed. Checkboxes, radios, and selects emit it when their value changes.
