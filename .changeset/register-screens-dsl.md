---
'@bake-native/core': minor
'@bake-native/react': minor
'@bake-native/octane': minor
---

Add composable `route('/thread/$id', { component, defaultParams?, defaultSearch?, bake? })`, `group('auth', [...])`, and `createRouter([...], { notFound? })` DSL with framework-agnostic `setScreenGroup()` / `screenGroup()` / `screenGroups()` / `subscribeScreenGroup()` (persisting the active group synchronously for frame-0 cold launch and immediately re-rendering across React and Octane), clean separation of path `route.params` (`defaultParams`) vs query `route.search` (`defaultSearch`) in Rust `bake-core` before Hermes starts (`viewsCreatedOnAdopt === 0`), per-route/per-group `bake: false` opt-out, and terminal `frames/__notFound.baked` 404 support.
