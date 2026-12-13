---
'@bake-native/core': patch
'@bake-native/react': patch
---

A `<List>` with a `style` lays out the same on the web and on native. On the web it was the page-scrolling list, as tall as all its rows, and the `style` was dropped. It is now its own scrollport with that style, like the native `bake-list`, and it virtualizes against its own scroll. On native, a List is a scroll container for layout: `flex: 1` in a column of auto height is 0 tall, as in Chromium, not as tall as its rows. Like a View, it doesn't shrink below its height.
