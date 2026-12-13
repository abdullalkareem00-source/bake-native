---
'@bake-native/core': patch
---

Android: the host reports its font's metrics to the core (`bake_host.font_metrics`, from `Paint.FontMetrics` of the typeface `measureText` uses, rounded as its line is), so inline text sits on its block's strut and inline boxes are their content area, as in Chromium.
