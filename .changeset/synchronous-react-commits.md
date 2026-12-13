---
"@bake-native/core": minor
"@bake-native/react": minor
---

Android, iOS, macOS, and Windows apply eligible live React layout updates before React layout effects run by default. Android and macOS expose `BakeNativeView.synchronousReactCommits`, iOS exposes `BakeNativeView.Options.synchronousReactCommits`, and Windows exposes `ViewOptions::synchronous_react_commits`. Set the option to `false` before loading a screen to retain queued application. Initial rendering and adoption retain their existing scheduling. On the web, ReactDOM continues to apply DOM updates during its commit.
