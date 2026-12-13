---
"@bake-native/core": patch
---

`env(safe-area-inset-*)` reads the real insets on iOS and macOS. On iOS, `BakeNativeView.Options(edgeToEdge: true)` draws the page under the status bar, the Dynamic Island, the home indicator and a landscape notch, and a transparent native header reads the bars' reach. The insets follow rotation, split view and safe-area changes, and the keyboard doesn't change them. On macOS, a full-size content view with automatic content insets off reads the transparent title bar's height as `top`, and the layout viewport no longer includes a title bar the page is inset from.
