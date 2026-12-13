---
name: bakenative-native
description: Resolve a BakeNative device capability or embedded view through installed APIs, the registry or a new typed implementation. Use when a flow needs platform code, permissions or host registration.
---

# Connect a platform feature

Run the local Bake CLI from the app root. The commands below use pnpm. Check the targets
and registry aliases in `bake.config.ts` first.

## Reuse available code

- Check built-in APIs, `native/` and `bake-modules.json`. Read the actual spec and verify
  the methods, permissions and target coverage the flow needs.
- Look up the capability in the [catalog](https://bake-native.com/docs/modules/registry)
  and the configured registry's `index.json`. The official index is
  https://bake-native.com/r/bake/index.json. In a source checkout, inspect `registry/r/index.json`.
- Preview a match with `pnpm exec bake add <name> --dry-run --json`. Inspect `unsupported`
  and the proposed file changes. For a team registry use `alias/name`. When it fits, run
  `pnpm exec bake add <name>` and keep the copied sources and lock file together.
  Preserve local edits. A failed registry request does not establish that a module is missing.

## Implement missing behavior

Extend a suitable local implementation for gaps. When no entry fits, follow the
[custom module and view guide](https://bake-native.com/docs/guides/native-modules).

- For callable APIs run `pnpm exec bake module new <Name>`. Define the public methods,
  types and failure behavior in the generated `.native.ts` spec first.
- For native UI run `pnpm exec bake view new <Name>`. Define props and events in the spec,
  then run `pnpm exec bake view gen <spec-path>` after spec changes.
- Replace the sample behavior with real implementations for each required target.
  Update tests and callers. Keep generated bindings and `.bake/` outputs generated.

## Finish the integration

Wire the typed API or view to the user action. Configure permissions, entitlements and
native dependencies. Handle denial, errors and unavailable hardware in the UI.
Run `pnpm exec bake check --json` and the relevant tests. Rebuild affected hosts so they
register the new code. For an embedded host, verify registration before bundle load.
Exercise the action on available targets and check the visible result and recovery path.
