---
'@bake-native/core': minor
---

On iOS, a page now runs to the bottom edge of its screen, under the home indicator, as a page does in mobile Safari: `BakeNativeRootView` no longer keeps the bottom safe area clear, and `env(safe-area-inset-bottom)` reports it, so `padding-bottom: env(safe-area-inset-bottom)` and `<SafeAreaView>` still clear the home indicator. The top and side insets are unchanged (`ignoresSafeArea` still opts into all four).
