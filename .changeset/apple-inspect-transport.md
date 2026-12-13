---
"@bake-native/core": minor
---

`bake inspect --target macos` and `--target ios-sim` reach debug apps on macOS and the iOS simulator: the app serves the inspect queries on a localhost port with a per-launch token (discovery in `/tmp/bakenative-inspect`), as Windows serves them on its pipe. Release builds have none of it.
