---
'@bake-native/core': patch
---

Adopting the baked first screen keeps a nested element between its text runs: `<Text>Outer {' '}<Text>accent</Text> tail</Text>` showed "accent" first on native, because the element took the baked node of the text before it.
