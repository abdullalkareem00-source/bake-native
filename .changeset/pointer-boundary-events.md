---
'@bake-native/core': patch
---

`pointerenter`, `pointerleave`, `pointerover` and `pointerout` fire on every native target, in Chromium's order: out on the node left, leave from it up to the common ancestor, over on the new node, then enter from the common ancestor down; enter and leave do not bubble, and nothing fires while the pointer stays over one node. The desktop host reports the node under the mouse (and none when the mouse leaves the window), iOS and Android report a hovering trackpad, mouse or stylus, and a touch enters before its pointerdown and leaves after its pointerup, as Chromium sends a touch's boundary events. A pointer a node captures keeps its boundary on that node until the capture ends. Trackpad and mouse presses on iOS and Android report `pointerType: "mouse"` and `pointerId: 1`.
