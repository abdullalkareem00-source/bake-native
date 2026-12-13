---
"@bake-native/core": patch
---

@bake-native/core now builds with Octane 0.27.1 (the `octane` peer and `compat.json`). A native build no longer fails when a module that imports `octane/signals` renders a child component, or holds a `use()` value or a `useMemo` with omitted dependencies: Octane 0.27.1's compiler keeps the DOM runtime's native-read helpers (`octane/internal/client`) out of universal modules, so the build no longer brings `document` and `globalThis.scheduler` into a native bundle. `useSignal$` and `style` objects holding signal handles work on native targets without a patched Octane.
