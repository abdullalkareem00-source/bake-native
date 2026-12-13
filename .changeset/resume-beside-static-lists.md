---
"bake-native": minor
---

Baked native builds now boot from a small resumable shell by default. `resumable` in `bake.config.ts` takes three values: `true` (default) starts the app right after the baked first screen, `'interaction'` waits for the first input, and `false` starts at once with no shell. The `--resumable`, `--no-resumable` and `--resumable-idle` flags and `resumable: { idleMs }` are removed, and the manifest's `resumableIdleMs` is replaced by `resumable: true | "interaction"`.

Octane can resume taps beside independent baked lists without loading the full app. Early taps retain their state when the runtime starts.
