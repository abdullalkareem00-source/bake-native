---
'@bake-native/core': patch
---

An RN `<Modal>` on native targets is no longer styled as an HTML `<dialog>`: the browser's default dialog styles (padding, border, white background, content-sized height centered in the window, and a gray backdrop) no longer apply to it, and it draws no backdrop of its own, like React Native and the web build. A `transparent` modal now covers the whole window and shows only what the app draws.
