---
'@bake-native/core': minor
---

App outputs carry third-party notices: `bake build` writes `THIRD_PARTY_NOTICES.txt` and `.json` next to every bundle (the npm packages and fonts it contains), `bake package --standalone` into the macOS `.app` (`Contents/Resources`) and next to the Windows executable (with the runtime's crates, the Rust standard library, Hermes and the VC++ runtime), and `bake build --xcframework` at the Swift package's root. The Apple runtime frameworks and the Android runtime AAR carry the runtime's notices. List your own entries with `notices` in `bake.config.ts`.
