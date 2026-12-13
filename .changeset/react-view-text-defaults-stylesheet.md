---
"@bake-native/core": minor
"@bake-native/react": minor
---

React's `View` and `Text` send less and check less on native targets. Their React Native defaults (flex column, `position: relative`, `box-sizing: border-box` and the rest) now come from a stylesheet of the adapter that `bake build` adds to the bundle. They are no longer sent as an inline style with every element. The defaults rank like a browser's own defaults: the app's rules, its class rules included, and the element's own `style` override them. A `Text` inside a `Text` needs no context provider on native targets.

`StyleSheet.create` now freezes each style it returns. A primitive checks and converts such a style once and renders the same host style afterwards. Assigning to a property of a created style throws in a module (strict mode); build a new object, or pass the changing value inline (`style={[styles.row, { width }]}`). Style validation reports the same errors with less work for each property.
