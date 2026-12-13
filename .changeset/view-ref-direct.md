---
"@bake-native/core": minor
"@bake-native/react": minor
"@bake-native/octane": minor
---

The `ref` of the built-in `View` gives a `ViewRef` in React and Octane. `ref.current.setTransform(transform().translate(x, y))` and `ref.current.setOpacity(0.5)` move and fade the native view from a frame loop without a render, a batch, a restyle, a layout or a commit. On the web they set the element's inline style. A later render that changes the view's `style.transform` or `style.opacity` shows the declared value again. A native view whose transform or opacity a transition, an animation, `translate` / `rotate` / `scale` or an overriding rule owns is not written, and the reason is logged once (`E_DIRECT_REFUSED`). `ref` on `Text`, `Image` or `Pressable` is an error that says to wrap it in a `View`.

Breaking: the benchmark helper `createDirectTransforms` and its `testing/direct` subpath in `@bake-native/core`, `@bake-native/react` and `@bake-native/octane` are removed. Use a `View` ref.
