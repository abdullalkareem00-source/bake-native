---
"@bake-native/core": minor
---

An app links only the first-party modules it uses. `bake build` records the `Clipboard`, `Linking` and `Share` modules a native bundle still calls in `manifest.json` `requires.modules`, and writes the host's registration of exactly those to `.bake/native/<target>`: a SwiftPM package (iOS, macOS), a Gradle module (Android) or a crate (Windows), all named `BakeNativeAppModules`. `bake native link` writes it elsewhere, or for several bundles at once. Each module is a build unit of its own (`BakeNativeModuleShare` and the other SwiftPM products, the `:modules-share` Gradle project, the `module-linking` cargo feature). `bake build --xcframework` and `bake package` compile in only the used modules, and a package refuses an update that needs a module it does not contain (`provides.modules`). `@bake-native/core/share` now also runs on Android.

Breaking for hosts: `BakeNativeModules.builtins()` no longer contains `Clipboard`, `Linking` and `Share`. Add the generated `BakeNativeAppModules` to the host (see the migration notes in the system modules guide).
