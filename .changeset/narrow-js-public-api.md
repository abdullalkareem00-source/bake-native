---
"@bake-native/core": minor
---

Import `defineConfig` and its config types from `bake-native`. Use the `bake` commands for native type generation, app/package checks and inspection. Import SwiftUI components from `@bake-native/core/ui/swift-ui`, use the named `native` import from `@bake-native/core`, and import the web scenario runner from `@bake-native/core/testing/native-scenarios`.

`bake package` always bakes the first screen and no longer accepts the standalone Swift package flags of `bake build`. The snapshot test command and internal diagnostic switches are hidden from app-facing help.
