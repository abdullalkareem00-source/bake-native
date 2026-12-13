---
"@bake-native/core": patch
---

iOS: a view whose only change is its transform (an animation, a moving list, a direct update) no longer runs a UIKit layout pass. Each pass ran UIKit's safe-area update on the view; with thousands of moving views that was most of the main thread's frame. Sizes, explicit layout requests, trait and safe-area changes still lay views out, and inner scroll views and text fields run every pass.
