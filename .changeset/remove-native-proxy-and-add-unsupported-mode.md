---
'@bake-native/core': minor
'@bake-native/react': minor
'@bake-native/octane': minor
'@bake-native/screens': patch
'bake-native': minor
---

Remove the legacy public `native` Proxy export in favor of `NativeModuleRegistry`, and add `unsupported?: 'throw' | 'noop'` to `NativeModuleRegistry.getEnforcing<T>(name, options?)`.

- `NativeModuleRegistry.getEnforcing<T>(name, { unsupported: 'noop' })` returns a safe no-op proxy on unsupported targets (validated at spec-parse time so only sync `void` methods and `onX` events can opt in) and omits the module from `manifest.requires` on targets without an implementation.
- `registry/modules/haptics` (`2.0.4`) opts into `unsupported: 'noop'`, so importing and calling `Haptics.impact('light')` directly works safely across all targets including Windows without `BAKE_TARGET` guards.
- `registry/modules/notifications` (`1.2.2`) migrates `push.ts` from `native.Notifications` to the direct `Notifications` spec import.
- Removes `export const native` from `@bake-native/core`, `@bake-native/react`, and `@bake-native/octane` (keeping `globalThis.native` as the internal host JSI install point).
