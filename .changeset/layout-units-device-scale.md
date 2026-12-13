---
"@bake-native/core": patch
---

Lengths and percentages are stored as Chromium stores them at the device's scale: a whole number of 1/64 device px (1/192 px at 3x), not of 1/64 px. Pages of fractional `rem` lengths at a large text size no longer end up shorter than in Chromium (a whole px over a long settings page on an iPhone).
