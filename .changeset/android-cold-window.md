---
"@bake-native/core": patch
---

Android gives an in-flight baked layout until first measure to finish prewarming. Visible boxes skip redundant culling walks, and empty structural boxes avoid recording canvas state for their own paint.
