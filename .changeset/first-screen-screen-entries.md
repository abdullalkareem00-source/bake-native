---
'@bake-native/core': patch
'@bake-native/react': patch
---

A native React app whose screens have their own entry files (`screens: { name: { entry } }` in `bake.config.ts`) and no `src/App.tsx` builds again: the first-screen check reads each screen's root component from its entry.
