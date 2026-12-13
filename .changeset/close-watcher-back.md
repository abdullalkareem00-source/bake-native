---
"@bake-native/core": minor
---

Add `CloseWatcher` on native targets. Android's back button and back gesture (predictive back included), Escape on a keyboard, Windows' Browser Back key, mouse back button and Alt+Left, macOS Command-period and the iOS VoiceOver escape gesture are close requests, as in Chromium on Android. A close request goes to the newest close watcher on the page: an open `auto` popover hides, and a `CloseWatcher` gets `cancel` and then `close`. With no close watcher, back keeps the platform's behavior: Android finishes the Activity or lets the host app handle it.

Unlike Chromium, `cancel` is always cancelable, so an app can keep the screen on back as React Native's `BackHandler` can, and watchers created without a user activation are not grouped. A `keydown` Escape that a listener cancels is no longer a close request, so it no longer closes a popover. The host schema adds the `CloseRequests` op and the `CloseRequest` event; the schema digest changes.
