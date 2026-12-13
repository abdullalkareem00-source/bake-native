# bake add: a module's native dependencies

> **TL;DR** A module declares its Swift packages, binaries, Maven artifacts, jniLibs and crates in `<Name>.native.json`. Only the generated units of bundles that call it link them, with exact versions and a license each. Proof: 15 rule tests pass.

Status: Done · Owner: gronxb · Date: 2026-12-12 · Type: reference

Part of [bake-add.md](../bake-add.md). Code: `packages/core/src/native-deps.ts`, `src/native-link.ts`.

## Problem

Some modules wrap native code of their own: RevenueCat, a prebuilt `.xcframework`, a Rust core.
Editing the host's SwiftPM, Gradle or Cargo files per module breaks `bake add`'s rule that the host projects never change.

## Decision

The file sits next to the spec; an app view uses `native/views/<Name>.native.json`.
It travels like the module's other files: `bake add` copies it, the lock hashes it, `bake diff` and `bake upgrade` merge it.

```json
{
  "apple": {
    "packages": [{ "url": "https://github.com/RevenueCat/purchases-ios.git", "exact": "5.3.0", "products": ["RevenueCat"], "license": "MIT" }],
    "binaryTargets": [{ "name": "CoreClient", "path": "frameworks/CoreClient.xcframework", "version": "2.0.0", "license": "LicenseRef-Proprietary" }],
    "frameworks": ["AVFoundation"]
  },
  "android": {
    "maven": [{ "coordinate": "com.google.android.play:review:2.0.2", "license": "Apache-2.0" }],
    "jniLibs": { "name": "core-client", "path": "jniLibs", "license": "LicenseRef-Proprietary" },
    "sources": ["generated"]
  },
  "windows": { "crates": { "uniffi": { "version": "0.28.3", "features": ["tokio"], "license": "MPL-2.0" } } }
}
```

A module the bundles do not call links none of its dependencies. The host projects do not change.

| Family | In the generated unit |
|---|---|
| iOS / macOS | `Package.swift`: `.package(url:exact:)` or `.package(url:from:)`; the products on the `BakeNativeAppModules` target (a view's on its own target); `.binaryTarget(path:)` or `.binaryTarget(url:checksum:)`; `linkerSettings: [.linkedFramework(...)]`. SwiftPM only, no CocoaPods |
| Android | `build.gradle.kts` of `:bakenative-app-modules`: `implementation("group:artifact:version")`, and `getByName("main").kotlin.srcDir(...)` / `jniLibs.srcDir(...)` |
| Windows | `Cargo.toml` of `bakenative-app-modules`: `[target.'cfg(windows)'.dependencies]`, versions pinned with `=` |

Each rule is a fail-closed `native-deps` finding at the key's line, saying what to write instead:

| Rule | What it requires |
|---|---|
| Reproducible | Maven coordinates (Gradle notation, optional `:classifier` and `@type` such as `@aar`) and crates name one exact version; `1.+`, `latest.release` and ranges are refused |
| | a Swift package takes `exact`, or `from` with the generated package's `Package.resolved` pinning a version in `[from, next major)` |
| | `swift package resolve --package-path .bake/native/ios` writes that file; a build that stops for it still writes the package. A remote binary target needs its `checksum` |
| Licensed | every dependency names its SPDX `license` (`LicenseRef-…` for your own code), optionally `licenseFile`; `bake build` lists name, version and license in the bundle's `THIRD_PARTY_NOTICES` |
| In the app | local paths are relative to the manifest and stay in the app; the built family's must exist, another family's may be built elsewhere |
| | they are linked, not copied: the module's sources leave them out. A registry item is text only, so `bake registry build` refuses binary target paths, jniLibs and path crates: publish them and declare them by URL or version |
| One copy | two modules or views declaring one library differently fail; the same declaration links once |
| Packages | `bake package` needs a `shared` `thirdParty` entry whose range holds each version: the host links one copy |
| | matched by name (a Swift package's identity, a binary target's or crate's name), a Maven artifact by `android.maven` or its artifact |

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Every rule rejects its bad case, and units get only called modules' deps | `pnpm exec vitest run packages/core/native-deps.test.ts -t "native deps:"` | `15 passed`, 8 skipped | ✅ 2026-12-12 |
| E2 | Android source folders | `packages/core/src/native-link.ts:663-664` | `kotlin.srcDir(` and `jniLibs.srcDir(` | ✅ 2026-12-12 |
| E3 | The whole file, `bake build` tests included | `pnpm exec vitest run packages/core/native-deps.test.ts` | 0 failed | ⏳ not rerun on this checkout: 165 s of `bake build`s. On a checkout 22 commits older: ❌ 2026-12-12, 1 failed, 21 passed, 1 skipped; the `tests/native-deps/app` 3-target build exited 143 (SIGTERM) |
