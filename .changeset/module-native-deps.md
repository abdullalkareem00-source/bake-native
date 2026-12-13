---
"@bake-native/core": minor
---

App modules and app views declare their native dependencies in `<Name>.native.json` next to the spec: Swift packages, binary targets and system frameworks on Apple, Maven artifacts, jniLibs and Kotlin source folders on Android, crates on Windows. `bake build` adds them to the generated Swift package, Gradle module or crate of the targets whose bundles use the module, lists each one in the bundle's third-party notices, and fails closed on unpinned versions, a missing license, a remote binary without a checksum, a path outside the app, or two modules that declare one library differently. `bake package` requires a shared `thirdParty` entry for each.
