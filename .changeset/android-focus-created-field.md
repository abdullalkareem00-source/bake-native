---
"@bake-native/core": patch
---

Android: a text field focused in the commit that creates it (a dialog or sheet that focuses its input as it opens) takes the focus and opens the soft keyboard, as in Chromium. The field kept its value, but the focus stayed on the screen and the keyboard stayed down.
