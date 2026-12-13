# Native module spec rules

> **TL;DR** A module is the one `interface <Name> extends NativeModule` in `<Name>.native.ts`. The parser refuses anything else with the file, the line and what to write instead (code `module-spec`); its tests reject each bad case.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

An author needs to know where a spec goes and what it may say.
A spec the generator misreads would ship a wrong contract to every host, so a bad spec must fail at build time.
Part of [Native module specs](../native-module-specs.md).

## Decision

| Where | File |
|---|---|
| An app's module | `native/<name>/<Name>.native.ts` (`<name>` is kebab case; `bake native new <Name>` writes it) |
| A registry module | `registry/modules/<name>/<Name>.native.ts`, copied into an app by `bake add` |
| Framework built-ins | `native/specs/` (Platform, Storage, BakeDialogs); Haptics is in the registry |

The registry's Share spec, trimmed:

```ts
import type { NativeModule } from '@bake-native/core';

export interface ShareContent { title?: string; text?: string; url?: string }
export type ShareAction = 'shared' | 'dismissed' | 'copied';
export interface ShareOutcome { action: ShareAction }

/** The system share sheet. */
export interface Share extends NativeModule {
  /**
   * Shows the share sheet; resolves when it closes.
   * @throws E_ARGUMENT nothing to share (no text and no url)
   * @throws E_UNAVAILABLE no window to present it from
   */
  share(data: ShareContent): Promise<ShareOutcome>;
}

export declare const Share: Share;
```

| The spec says | It means |
|---|---|
| `interface <Name> extends NativeModule`, exactly one | the module; `<Name>` is the JS name `native.<Name>` and the file name |
| `export declare const <Name>: <Name>;` (optional) | app code imports the module from the spec; `bake build` binds it to `native.<Name>` |
| another exported `interface` | a record |
| an exported union of string literals | an enum |
| an exported union of in-place object types sharing one string-literal field | a tagged union, keyed by that field |
| a method returning `Promise<T>` | async; any other return type is sync; `void` and `Promise<void>` return nothing |
| `readonly name: T` | a constant, read once when the module is installed |
| `p?: T` | an optional parameter (trailing only) or an optional record field |
| `T \| null` as a return or field type | may be null |
| `@throws E_CODE text` in the JSDoc | a code JS can branch on, copied into each language's docs |
| `@permission name` on the module or a member | a permission the app must declare |
| `declare module '@bake-native/core'` adding the module to `NativeModules` | types `native.<Name>`; nothing else may go in that block |

Types are imported from `@bake-native/core`, `@bake-native/octane` or `@bake-native/react`; any other import is an error.
Nothing else may be exported: no classes and no runtime values.

The parser also refuses these, each with a fix in its message:

- a writable property (a module has no JS-visible state);
- `@ui`: threads are not in the spec, the implementation picks one (see [threads-and-errors.md](threads-and-errors.md));
- more than 3 parameters (pass a record), a member declared twice, or a generic method;
- a member name the generated code uses (`name`, `definition`, `members`, `invoke` and others), or `self`, `init` and the like;
- a record field whose name is a keyword in Swift, Kotlin or Rust (member, parameter and enum-case names are escaped instead);
- a function-typed parameter that is not an event listener (see [events.md](events.md)).

Dependencies (a view controller, an Activity, an app service) are not in the spec either.
They are the implementation's initializer parameters, in its own language.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Each bad spec fails with its line and fix | `pnpm exec vitest run packages/core/native-specs.test.ts -t "what a spec cannot say"` | `1 passed` | ✅ 2026-12-12 |
| E2 | The module binding is accepted only in its one form | `pnpm exec vitest run packages/core/native-specs.test.ts -t "ambient module binding"` | `1 passed` | ✅ 2026-12-12 |
| E3 | Sync, async, constants, optionals and enums read as the table says | `pnpm exec vitest run packages/core/native-specs.test.ts -t "sync, async, constants"` | `1 passed` | ✅ 2026-12-12 |
| E4 | App modules live in `native/<name>/` | `packages/core/src/registry.ts:35` | `export const MODULES_DIR = 'native';` | ✅ 2026-12-12 |
| E5 | `@permission` tags are read and checked | `pnpm exec vitest run packages/core/native-specs.test.ts -t "@permission"` | `1 passed` | ✅ 2026-12-12 |
