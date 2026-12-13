---
'@bake-native/core': patch
---

`wheel` reaches elements on the desktop targets and Android: a mouse wheel or trackpad scroll goes, as a cancelable WheelEvent in CSS pixels (a wheel turned down is a positive `deltaY`), to the nearest element listening for it before anything scrolls, and `preventDefault()` cancels the scroll, as in Chromium. Before, a `wheel` listener never ran. iOS sends no wheel (a touch scrolls), as `native-support.json` says.
