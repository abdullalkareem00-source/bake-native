---
"@bake-native/core": minor
---

`document.visibilityState`, `document.hidden` and the `visibilitychange` event on native targets: the app going to the background is a hidden tab (iOS: background, macOS: the window covered or minimized, Android: the window not showing, Windows: minimized), coming back a visible one. The first render always sees `visible`. Other `document` event types are a build error (`document-event`).
