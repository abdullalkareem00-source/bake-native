---
"@bake-native/core": minor
"@bake-native/react": minor
---

Generate typed React components from native view specs. React and Octane wrappers use the same native props, event slots, commands and platform implementations.

Windows builds now report app-declared views at their use site and suggest a platform fallback. Native linking also rejects a bundle that requires a missing view or an incompatible view signature.
