---
'@bake-native/core': patch
---

On iOS, a screen drawn edge to edge with `<Header hidden />` no longer moves its page down by the status bar (the page scroll view adjusted its insets for a bar it did not show, and a `100vh` page's bottom went off the screen). Only a visible, opaque bar insets the page, and only at the top: the bottom is the page's own (`env(safe-area-inset-bottom)`), so it is no longer counted twice under a bar, a pinned tab bar or the keyboard.
