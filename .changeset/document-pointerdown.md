---
'@bake-native/core': minor
'@bake-native/react': minor
---

`document.addEventListener('pointerdown', fn, { capture })` works on native targets: the document is the stage above the root, so its capture listeners run before the elements' and its other listeners after them, with `currentTarget` the document. A press anywhere on the page reaches it: on text, on empty space, on a scroll view and on a button. Every other document event type is still a build error (`document-event`) and a TypeError at run time. A touch host's `pointerdown` and `pointerup` now carry `button: 0`, as on the web.

Hosts: the core now gives the root node's handlers to the host view the page is in. iOS sends a touch only to the nearest view with pointer handlers, as the GPUI host does, so the page does not send a press a nearer element already sent. On Android, the page root (a ScrollView) takes no touch listener. Instead, the root view sends a press that no element sent to the root's node, after its children had it.

Radix DismissableLayer listens on the document for `pointerdown`, as published. A press outside every layer now closes an open NavigationMenu, as in Chromium. A press is inside a layer when it went down in the layer's React tree, including its portalled child layers, or in a branch. A layer whose Popper content is in the top layer leaves outside presses to the core's light dismiss, so the press is reported once. Deferred presses (a dialog) are still reported when they end on the overlay. `onPointerDownOutside` and `onInteractOutside` on NavigationMenuContent are supported. `onFocusOutside` still throws, because focus leaving the content is not reported.
