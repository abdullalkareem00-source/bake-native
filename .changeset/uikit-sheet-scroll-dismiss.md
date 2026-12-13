---
"@bake-native/core": patch
---

Fix iOS UIKit `<dialog open>` sheet teardown leaving the restored dialog view visible when `freezeForDismiss()` falls back to `completePendingSheetDismiss` or non-animated dismissal, and restore `BakeScrollView.keyboardDismissMode = .onDrag` so scrolling dismisses the software keyboard consistently with `scrollViewWillBeginDragging`.
