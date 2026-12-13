# @bake-native/toolchain-linux-x64

The prebuilt native compiler `@bake-native/core` runs on Linux x64 (glibc), in `bin/`:

- `hermesc`: the Hermes bytecode compiler (`app.hbc`)

`hermesc` is built from Hermes [`f7b0b8632a92`](https://github.com/facebook/hermes/commit/f7b0b8632a926720a777564d1264c027a95bb49f) (HBC bytecode v100). Hermes is MIT licensed by Meta Platforms, Inc.; BakeNative is Apache-2.0 licensed (`LICENSE` has both).

Do not install it directly: `@bake-native/core` lists it as an optional dependency, and the package manager installs the one that matches the host's `os` / `cpu`. `bake` checks `BAKE_HERMESC` first, then this package, and refuses a `hermesc` whose bytecode version differs from `@bake-native/core/compat.json`.

Released in lockstep with `@bake-native/core` (same version), from `packages/toolchain-linux-x64` in https://github.com/gronxb/bake-native.
