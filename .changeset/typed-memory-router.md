---
'@bake-native/router-core': minor
'@bake-native/react-router': minor
'@bake-native/octane-router': minor
'@bake-native/core': patch
---

Add an optional in-memory router for React and Octane. Each visit keeps its own parameters and component state, and native back gestures update the stack once. Native builds split static route imports used by createRouter into on-demand screen chunks.
