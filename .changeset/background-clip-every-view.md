---
'@bake-native/core': patch
---

`background-clip: padding-box` is painted on every view kind that draws a background, not only containers: text, inputs, text areas, scroll views and lists (the background stays on the visible box while the content scrolls), images, SVG, charts and select, on iOS, Android, macOS and Windows. Android now also draws the background and border of SVG, chart, video and control views, and keeps a scroll view's background in place while it scrolls.
