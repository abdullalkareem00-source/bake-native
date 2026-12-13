---
"@bake-native/core": minor
"@bake-native/react": minor
"@bake-native/octane": minor
---

Unify React Native-compatible components, hooks, and platform APIs directly on the root exports of both `@bake-native/react` and `@bake-native/octane` (`View`, `SafeAreaView`, `Text`, `Image`, `ImageBackground`, `Pressable`, `TouchableOpacity`, `TouchableHighlight`, `ScrollView`, `List`, `TextInput`, `Switch`, `ActivityIndicator`, `Modal`, `Chart`, `CustomView`, `StyleSheet`, `Platform`, `Dimensions`, `PixelRatio`, `useWindowDimensions`, `Linking`, `Share`, `Alert`, `AppState`), remove the `@bake-native/react/rn` subpath, and enforce root export parity between `@bake-native/react` and `@bake-native/octane` in `tools/check-js-api.ts`.
