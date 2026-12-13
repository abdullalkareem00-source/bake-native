---
"@bake-native/core": minor
---

iOS and macOS: the Swift public API is only what an app calls or implements (about 390 symbols, from about 2,600). Host internals (the `Bake*` ABI types, renderers, header and tab bar models, the error overlay) are `package`; the glue `bake build` generates imports `@_spi(BakeNativeGenerated)`; diagnostics, measurement and e2e hooks (frame cache and time limit options, `BakeNativePrewarm`, `root`, launch metrics) are `@_spi(Testing)`. `BakeNativeView.Options` keeps `edgeToEdge` and `fitsContent`; prewarm is `BakeNativeBundle.prewarm(_:)`. The xcframework builds pass `-package-name BakeNative`. `native/swift-public-api.txt` is the reviewed list `pnpm check` holds the sources to.
