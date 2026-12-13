---
"@bake-native/core": minor
"@bake-native/screens": patch
---

Allow importing native modules directly from their TypeScript specs (`import { Clipboard } from '../native/clipboard/Clipboard.native'`). Module specs may declare `export declare const <Name>: <Name>;`; `bake build` lowers those imports into pure lazy `native.<Name>` bindings on web and native targets while preserving static target checks, `hasNative` guards, per-module linking, and member-level OTA signatures. Registry specs, `bake native new` templates, `@bake-native/screens/spec`, and `tsconfig.native.json` (`allowImportingTsExtensions`) are updated to match; `native.<Name>` remains supported.
