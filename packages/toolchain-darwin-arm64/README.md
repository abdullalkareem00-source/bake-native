# @bake-native/toolchain-darwin-arm64

The prebuilt native tools and desktop host `@bake-native/core` runs on macOS on Apple silicon, in `bin/`:

- `hermesc`: the Hermes bytecode compiler (`app.hbc`)
- `bakenative-app`: the GPUI desktop host for macOS

And in `apple/`, the prebuilt Apple runtime iOS apps link:

- `BakeNative.xcframework.zip`: `BakeNativeKit` (iOS and the iOS simulator), Apple silicon, with the Rust core and Hermes linked in.
- `runtime.json`: what it was built for (the `@bake-native/core` version, runtime, host protocol, Hermes), the archive's SHA-256 and its slices.

`bake native link --target ios` unpacks it into the app as the local Swift package `.bake/native/bakenative`, and refuses a runtime that does not match `@bake-native/core/compat.json`.

`hermesc` is built from Hermes [`f7b0b8632a92`](https://github.com/facebook/hermes/commit/f7b0b8632a926720a777564d1264c027a95bb49f) (HBC bytecode v100); `bakenative-app` and the Apple runtime are built from `native/rust` of the same BakeNative release. Hermes is MIT licensed by Meta Platforms, Inc.; BakeNative is Apache-2.0 licensed (`LICENSE` has both).

Do not install it directly: `@bake-native/core` lists it as an optional dependency, and the package manager installs the one that matches the host's `os` / `cpu`. `bake` checks `BAKE_HERMESC` first, then this package, and refuses a `hermesc` whose bytecode version differs from `@bake-native/core/compat.json`.

Released in lockstep with `@bake-native/core` (same version), from `packages/toolchain-darwin-arm64` in https://github.com/gronxb/bake-native.
