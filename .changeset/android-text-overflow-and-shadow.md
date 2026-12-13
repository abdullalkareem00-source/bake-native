---
'@bake-native/core': patch
---

Apply `shadowOpacity` to `shadowColor` in web `boxShadow`, paint `ShadowSpec` drop shadows on Android, stop ellipsizing `white-space: nowrap` without `text-overflow: ellipsis` on Android, and clamp `line-clamp` text at word boundaries before appending `…` to match Chromium.
