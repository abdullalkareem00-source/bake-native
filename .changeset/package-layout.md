---
"@bake-native/core": minor
"bake-native": patch
"@bake-native/react": minor
"@bake-native/octane": minor
"@bake-native/screens": patch
"@bake-native/router-core": patch
"@bake-native/react-router": patch
"@bake-native/octane-router": patch
"create-bake-app": patch
---

Runtime files now ship by directory. Update imports that used these removed entry points.

- Use `@bake-native/react/signal` for `signal/reconciler` and `signal/list`.
- Use `@bake-native/octane/signal` for `signal/adapter`.
- Import `resolveOctaneConfig` from `@bake-native/octane/compiler`.
- Import scenario helpers from `@bake-native/core/host` in place of each renderer's `testing/native-scenarios`.

Removed the obsolete `directStyleBindings` helper from `@bake-native/core/host` after the migration to Signal Engine.
