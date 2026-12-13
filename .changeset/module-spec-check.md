---
"@bake-native/core": minor
---

`bake build` and `bake check` fail when an app module's implementation does not adopt its generated contract or lacks a member of its spec (`module-spec-<name>`, with the contract's line), reading the files, so `bake check` catches it for iOS and Android on a machine that cannot compile them.
