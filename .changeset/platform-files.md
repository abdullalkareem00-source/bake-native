---
"@bake-native/core": minor
---

`bake build` resolves platform files as Metro does: on each target an app import of `./Screen` picks `Screen.ios.tsx` (`.android`, `.macos` / `.mac`, `.windows`, `.web`), then `Screen.native.tsx`, then `Screen.tsx`. An ambiguous import (`platform-file-ambiguous`) or one with files for other targets only (`platform-file-missing`) fails the build at the import.
