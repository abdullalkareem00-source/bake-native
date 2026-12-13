---
"@bake-native/core": patch
"@bake-native/octane": patch
---

Octane views with a signal bound to a numeric inline translation can move in one native call per view. Mixed layout updates and CSS motion keep their ordinary commit behavior.
