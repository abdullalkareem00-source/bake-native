---
'@bake-native/core': patch
---

A child inherits its parent's inline `style` (color, font size, weight and style, letter spacing, line height) as it inherits a class's. With a stylesheet loaded, children inherited only the parent's stylesheet values, so a React Native `<Text style={{ fontWeight: '700' }}>` painted its nested `<Text>` at 400.
