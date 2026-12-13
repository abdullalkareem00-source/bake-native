---
"@bake-native/core": patch
---

Android views now allocate drawing resources as styles need them and reuse measurements for repeated text labels. Scrolling updates sticky and fixed views without traversing unrelated rows.
