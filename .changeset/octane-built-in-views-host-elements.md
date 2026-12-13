---
"@bake-native/core": minor
"@bake-native/octane": minor
---

Octane's `View` and `Text` now cost what their host elements cost. `bake build` puts the host element (`bake-container` and `bake-text` on native targets, `div` and `span` on the web) in the place of a `View` or a `Text` that only passes its props on (`class`, `style`, `nativeID`, `testID`, `accessibilityLabel`), before Octane compiles the file. The view joins the template of the component it is written in, and a `@for` row of built-in views mounts as one template run. A use with a `ref`, a `key` or a spread stays a component, as does every use in a file that has a scoped `<style>` block or uses the imported name as a value.

The AOT check reads these views as the compiler does. A `Text` or a `View` inside a `@for` row is no longer reported as a component in the row (`aot-template-program`). The rules for host elements now apply to them: a `class` or a `style` built at runtime on a `View` or a `Text` is reported as it is on a `div` (`aot-static-style`), and so is an attribute set twice (`aot-control-flow`). A build that passed strict AOT with such a view now fails with the same rewrite the element gets.
