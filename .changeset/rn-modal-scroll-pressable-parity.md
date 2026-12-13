---
"@bake-native/core": patch
"@bake-native/react": patch
"@bake-native/octane": patch
---

Improve cross-platform React Native primitive parity and compiler diagnostics: add `pointerEvents` style support, imperative `ScrollView` handle (`scrollTo`/`scrollToEnd`), async multi-button `Alert.alert`, CSS `translateY` transforms in `KeyboardAvoidingView`/`KeyboardStickyView`, full-viewport `Modal` sizing and hoisted modal frame offset preservation on UIKit, clamped `setContentOffset` on UIKit, `Text` `numberOfLines` clamping on native targets, forwarded `Pressable` function-style/children handling in host-call rewrites, static `SpreadElement`/`undefined`/parameter style tracking in the React compiler, and linear-time string scanning in `fail-closed` analysis.
