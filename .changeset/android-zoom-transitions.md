---
"@bake-native/core": patch
---

Android zooms shared elements between Activities the platform way: `BakeNativeScreen.zoomTransitions` sets the shared element set (fast-out-slow-in, 300 ms) and a window fade that leaves the system bars alone, `matchSharedElements` maps names to the current views (a gone source cell fades instead), and `returnOnBack` runs the return on back and predictive back. An element's image keeps its `object-fit` at every size of the transition instead of being cut by the moving bounds, and a page fades as one during a window transition.
