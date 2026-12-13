# @bake-native/toolchain-win32-x64

The prebuilt native tools and desktop host `@bake-native/core` runs on Windows x64, in `bin/`:

- `hermesc.exe`: the Hermes bytecode compiler (`app.hbc`)
- `bakenative-app.exe`: the GPUI desktop host for Windows
- `hermesvm.dll`, `bakenative_hermes.dll`: the Hermes VM `bakenative-app.exe` loads
- `msvcp140.dll`, `vcruntime140.dll`, `vcruntime140_1.dll`: the Microsoft Visual C++ runtime `bakenative-app.exe` and the Hermes DLLs use, deployed next to them so no VC++ redistributable has to be installed. `hermesc.exe` links the C runtime statically.

`hermesc` is built from Hermes [`f7b0b8632a92`](https://github.com/facebook/hermes/commit/f7b0b8632a926720a777564d1264c027a95bb49f) (HBC bytecode v100); `bakenative-app.exe` is built from `native/rust` of the same BakeNative release. Hermes is MIT licensed by Meta Platforms, Inc.; BakeNative is Apache-2.0 licensed (`LICENSE` has both).

Do not install it directly: `@bake-native/core` lists it as an optional dependency, and the package manager installs the one that matches the host's `os` / `cpu`. `bake` checks `BAKE_HERMESC` first, then this package, and refuses a `hermesc` whose bytecode version differs from `@bake-native/core/compat.json`.

Released in lockstep with `@bake-native/core` (same version), from `packages/toolchain-win32-x64` in https://github.com/gronxb/bake-native.
