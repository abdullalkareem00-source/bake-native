# BakeNative native module registry

The official registry `bake add` copies modules from. Each module is a folder in `modules/<name>/`:

- `module.json`: `name`, `version`, `description`, and optionally `bake` (the @bake-native/core versions it
  works with, such as `>=0.0.1`) and `dependencies` (other module names).
- `<Name>.native.ts`: the spec, the one source of truth.
- The implementations, one per platform, named by platform: `*.ios.swift`, `*.mac.swift` (or one
  `*.swift` for both), `*.kt` (Android), `*.rs` (Windows), `*.web.ts`. The platforms a module
  supports are the implementations it has.

`r/` is the registry as served (https://bake-native.com/r/bake, copied there by the docs build): `r/index.json`
and `r/<name>/<version>.json`, generated: run `node packages/core/bake.ts registry build`
after changing a module, with a new `version` in its `module.json` (a published version never changes;
the build refuses to rewrite one). Design: `docs/design/bake-add.md`.

The docs build serves the frozen original registry at `/r` for installed clients.
Its index is `legacy-index.json`. The immutable version files it names also
remain in `r/` so `bake upgrade` can merge app-owned edits against the original source.
