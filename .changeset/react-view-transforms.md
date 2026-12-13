---
"@bake-native/react": patch
---

`View` styles take a CSS transform string of `translate`, `translateX`, `translateY`, `scale`, `scaleX`, `scaleY` and `rotate` functions, such as `"translate(4px, 8px) rotate(45deg)"`, so moving views can use transform-only updates. Other transform functions are an error that names the supported ones.
