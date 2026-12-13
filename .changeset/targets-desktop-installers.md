---
"@bake-native/core": minor
---

Support configured desktop targets inside `bake.config.ts` `targets` (`{ target: 'mac', dmg, minimumSystemVersion, resources }` and `{ target: 'windows', nsis, resources }`), add `app.publisher` and `app.copyright`, emit macOS `.dmg` and Windows NSIS setup `.exe` installers during `bake package --standalone`, and document the schema and CLI behavior. Note: widening `BakeConfig['targets']` from `BakeTarget[]` to `readonly BakeTargetEntry[]` may require narrowing in code that reads the raw `BakeConfig` type directly.
