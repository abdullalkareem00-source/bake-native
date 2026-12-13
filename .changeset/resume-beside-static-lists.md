---
"bake-native": minor
---

Baked native builds now defer startup until interaction by default. Set `resumable: false` or pass `--no-resumable` for immediate startup. Set `resumable: { idleMs: 50 }` to run startup effects even without input.

Octane can resume taps beside independent baked lists without loading the full app. Early taps retain their state when the runtime starts.
