---
"bake-native": minor
"create-bake-app": minor
---

Extend `bake run` across all five targets (`ios`, `android`, `mac`/`macos`, `windows`, and `web`). Running `bake run <target>` builds the native host when needed and starts HMR development mode by default, while `--release` builds and launches the release app (or serves the production `dist/web` bundle for web). Update `create-bake-app` templates to wire debug-only HMR dev support in the macOS and Windows GPUI hosts and generate `bake run <target>` scripts for every selected platform.
