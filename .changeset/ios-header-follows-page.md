---
'@bake-native/core': minor
---

On iOS, the navigation bar of a BakeNative screen follows a dark page, as Safari's bars follow the page background: a dark bar in the page's color, light title and back chevron. This holds for the host's own bar (a brownfield screen's title) and for a `Header` without colors of its own. Only the screen's own navigation item changes: the bar's tint, the host view and other screens stay the host's unless it sets `syncsHostSystemChrome`.
