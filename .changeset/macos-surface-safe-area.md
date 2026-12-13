---
"@bake-native/core": patch
---

macOS: `BakeNativeSurface` fills the window under a hidden title bar (`app.desktop.window.titleBar: 'hidden'`). SwiftUI kept it inside the window's safe area, which left a band of the title bar's height above the page; apps no longer need `.ignoresSafeArea()` on it. The page view keeps the insets to itself, as before (`env(safe-area-inset-*)`, content insets). `BakeNativeSurface` is now a SwiftUI `View` rather than an `NSViewRepresentable`: code that called its `makeNSView`, `updateNSView`, `dismantleNSView` or `sizeThatFits` uses it as a plain SwiftUI view instead (put it in a view hierarchy, or `NSHostingView(rootView: BakeNativeSurface(...))`).
