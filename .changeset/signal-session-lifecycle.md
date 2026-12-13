---
"@bake-native/core": patch
---

Call `dispose()` on a Signal session when retiring it to detach viewport and document listeners and cancel pending work.
SwiftUI events now reach only controls attached to the host that sent the event.
