---
"@bake-native/core": patch
---

On iOS and macOS a screen whose elements have thousands of children opens much sooner. Placing each child used to cost time in proportion to its siblings. A first screen of 2,431 native views on one parent applied in 106 ms instead of 1.25 s on the iOS simulator, and in 53 ms instead of 160 ms on macOS. It was committed 153 ms after the tap instead of 2.7 s.
