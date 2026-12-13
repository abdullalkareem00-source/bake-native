---
'@bake-native/react': patch
'@bake-native/octane': patch
---

Support `onKeyDown` on `TextInput` and `Modal` across web and native targets so multiline composers can handle desktop keyboard shortcuts (such as Enter to send vs Shift+Enter for a newline) and modal dialogs can handle Escape key dismissal.
