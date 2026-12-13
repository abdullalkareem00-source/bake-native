---
'@bake-native/core': patch
'@bake-native/octane': patch
---

Keep the live child order when a new sibling appears before a baked view. The shared renderer and Octane direct adapter reuse matching views and remove unused baked children without clearing the parent.
