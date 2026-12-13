---
"@bake-native/core": patch
---

The iOS host looks again at an off-screen view it has not made yet only when an update moved that view or something above it, or when the scroll position changed. An update to one row of a long screen no longer checks every waiting view twice.
