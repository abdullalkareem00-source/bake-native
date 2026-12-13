---
'@bake-native/react': patch
---

On the web a `TextInput` has React Native's box: its `height` includes its border and padding, and it has no margin, padding or border of its own (the input or textarea gets the class `bake-textinput`, which `primitives.css` styles with no specificity). A `TextInput` with `height: 36` is 36px tall in the browser, as on native (it was 46px).
