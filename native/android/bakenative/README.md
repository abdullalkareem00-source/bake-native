# BakeNative Android Host (`:bakenative`)

Android native runtime library for BakeNative's Signal Engine architecture (`com.bakenative`).

## Architecture

- **`BakeNativeRootView`** (`com.bakenative.BakeNativeRootView`): Android `FrameLayout` host that embeds a BakeNative app or screen. Loads an optional baked `.baked` snapshot (`frame.baked`) immediately on first frame and adopts the live Hermes bundle (`app.hbc`) in place.
- **`BakeViewHost` / `BakeViews` / `BakeRecyclerList`** (`com.bakenative`): Direct Android `View` and `RecyclerView` host driven by `bake-core` + `bake-jsi` (Hermes) via `native/rust/crates/bake-host-android/src/host_jni.rs` (`libbakenative.so`).
- **`BakeNativeScreen`** (`com.bakenative.BakeNativeScreen`): Brownfield screen integration helper.
- **`HeaderIcons`** (`com.bakenative.HeaderIcons`): Built-in Material vector icons for native `<Header>` bars.

## Building Native Libraries

`build-rust.sh` cross-compiles `libbakenative.so` (`bake-host-android`) with `cargo ndk` and stages it alongside `libhermesvm.so` and `libc++_shared.so` into `build/rustJniLibs/<abi>`:

```sh
BAKE_HERMES_ARTIFACTS=native/hermes/artifacts native/android/bakenative/build-rust.sh
```

To build and test the Android library:

```sh
cd native/android
./gradlew :bakenative:testDebugUnitTest
```
