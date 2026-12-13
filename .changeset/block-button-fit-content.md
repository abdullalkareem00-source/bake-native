---
'@bake-native/core': patch
---

A `<button>` with `width: auto` in a block container is as wide as its content, as in Chromium (it was as wide as the container). A flex or grid item still stretches. On native, a React Native `<TouchableOpacity>` row in a `<List>` slot is now 245.28px wide where Chromium lays it out at 245.28px.
