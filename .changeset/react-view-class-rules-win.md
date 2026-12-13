---
"@bake-native/react": patch
---

A class rule now overrides the defaults of React's `View` and `Text`, as a browser's own defaults give way to the page's CSS. `<View className="pin" />` with `.pin { position: absolute; left: 10px; … }` lays out as `<div className="pin">` on every target; before, the View kept `position: relative` and the other defaults over the class. Properties no rule sets keep the React Native defaults. On the web a `View` is a `div` with the class `bake-view` and a `Text` a `span` with the class `bake-text`, and their defaults no longer come inline. An app that set a defaulted property in a class rule with `!important` to win can drop the `!important`.

`View` accepts `aria-hidden`: the View and its subtree leave the accessibility tree on every host, as a `div` with `aria-hidden` does. A value other than a boolean (or `"true"` / `"false"`) is a build error.
