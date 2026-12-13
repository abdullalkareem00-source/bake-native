---
"@bake-native/core": patch
---

On native targets, a text field edited and then left by a tap on another element fires its `change` even when nothing on the page listens to pointer, focus or blur events. The change waited for the next event that reached JavaScript, so an Octane `onChange` did not run when focus moved away.
