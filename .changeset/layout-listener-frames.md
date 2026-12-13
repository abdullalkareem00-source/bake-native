---
"@bake-native/core": patch
---

What an `onLayout` listener renders reaches the screen in the same frame as the layout that called it: a turn's frames are published once its layout listeners ran (as Chromium runs ResizeObserver callbacks before it paints), so a list that sizes its rows from its container no longer shows one frame without them. The listener rounds stay bounded, so a listener that keeps resizing its own box does not hold frames back.
