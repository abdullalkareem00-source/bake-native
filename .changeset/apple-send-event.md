---
"@bake-native/core": patch
---

iOS and macOS: `BakeNativeView.sendEvent(_:json:)` sends a host event to the page, received in JS with `host.on(name)`. It replaces `root.send { $0.hostEvent(...) }` in app code.
