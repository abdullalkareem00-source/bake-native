---
"@bake-native/core": patch
---

macOS: accessibility frames follow CSS transforms. VoiceOver and Accessibility Inspector now find a translated, scaled or rotated element where it shows; before, they found it where it would be without its own and its ancestors' transforms.
