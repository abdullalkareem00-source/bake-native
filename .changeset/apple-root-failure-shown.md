---
"@bake-native/core": patch
---

iOS and macOS: a screen whose root fails (an incompatible bundle, a missing native module, a core error) says so in the view, in release builds too, instead of staying empty, and every root error goes to the unified log (subsystem `com.bakenative`) whether or not the app listens to `onEvent`.
