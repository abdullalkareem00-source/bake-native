---
'@bake-native/core': patch
---

The page behind your app is now the color Chromium paints there. The canvas takes html's background, else body's, else white. A page shows the dark canvas (#121212) only when it opts into a dark `color-scheme`; the system being in dark mode alone does not do it. The desktop host and the Android host used to paint the system's dark background behind a page that set none, so a light app in dark mode showed a black page. When both html and body set a background, html's now wins, as in Chromium; before, body's did.
