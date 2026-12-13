---
"@bake-native/core": patch
---

Allow iOS apps that manage scrolling and keyboard placement themselves to set `BakeNativeView.Options.scrollsPage = false`. The native SwiftUI navigation bar can then avoid the iPhone Duo's reserved regions.

Add `data-bake-keyboard="ascii"` for iOS text inputs that forward physical key mappings, such as remote desktop controls. Standard numeric and email input modes retain their existing keyboards.

Advertise `beforeinput` in the runtime compatibility table. Mobile text edits already dispatch this event.
