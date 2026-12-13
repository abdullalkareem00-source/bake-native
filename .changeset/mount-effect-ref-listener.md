---
"@bake-native/core": patch
---

Let `addEventListener` and `removeEventListener` on a ref work in a mount effect of the first render. They used to throw E_NO_LAYOUT before the first commit, and on a baked first screen the error unmounted the React root and blanked the screen. The registration now waits, in order, behind the batch that creates the element. An unsupported event name still throws E_UNSUPPORTED at once.

A tap now reaches a `click` listener added with `addEventListener` on iOS, Android and Windows. Before, only a JSX `onClick` made a view clickable and received the tap.
