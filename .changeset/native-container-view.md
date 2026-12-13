---
"@bake-native/react": patch
"@bake-native/octane": patch
"@bake-native/core": patch
---

Create built-in View containers with the first baked frame on native targets. React and Octane share the host kind and use a platform opacity update when the view's other paint and layout properties stay the same. Eligible opacity changes reuse the computed style and layout.

React and Octane Text share a built-in native text kind with the core's baked and live text runs. UIKit updates changed text runs without reconfiguring the surrounding view.
