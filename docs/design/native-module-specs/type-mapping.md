# Native module spec type mapping

> **TL;DR** Each spec type has one fixed form in Swift, Kotlin, Rust and the schema, below. The schema strings are the ones the hosts wrote before specs, so a module that moves to a spec keeps its OTA member signatures.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

The author writes TypeScript once and implements the contract in another language.
Each side must agree on every type, and OTA compatibility hashes the schema strings, so they cannot drift.
Part of [Native module specs](../native-module-specs.md).

## Decision

| Spec (TS) | Swift | Kotlin | Rust | Schema (`native-modules.json`) |
|---|---|---|---|---|
| `string` | `String` | `String` | `String` | `string` |
| `number` | `Double` | `Double` | `f64` | `number` |
| `Int` (from `@bake-native/core`) | `Int` | `Long` | `i64` | `number`, with an integer check on input |
| `boolean` | `Bool` | `Boolean` | `bool` | `boolean` |
| `T \| null` | `T?` | `T?` | `Option<T>` | `T \| null` |
| `p?: T` (parameter) | `p: T?` | `p: T?` | `p: Option<T>` | `optional: true` |
| `f?: T` or `f: T \| null` (record field) | `var f: T?` | `val f: T? = null` | `f: Option<T>` | `f?: T \| null` |
| `T[]` | `[T]` | `List<T>` | `Vec<T>` | `T[]` |
| `Record<string, T>` | `[String: T]` | `Map<String, T>` | `HashMap<String, T>` | `Record<string, T>` |
| `unknown` | `BakeNativeAny` | `Any?` | `Any` | `unknown` |
| record `interface P` | `struct P` | `data class P` | `struct P` | the object type, written in place |
| `'a' \| 'b'` | `enum E: String` | `enum class E(val raw: String)` | `enum E` | `'a' \| 'b'` |
| `{ type: 'a'; x: T } \| { type: 'b' }` | `enum E { case a(x: T); case b }` and a nested `Tag` | `sealed interface E` with `data class A`, `data object B` | `js_union!` `enum E ["type"] { A = "a" { x: T }, B = "b" {} }` | the union, written in place |
| `Promise<T>` | `async throws -> T` | `suspend fun ...(): T` | `fn ...(&self) -> Result<T, ModuleError>`, on a worker | kind `asyncFunction` |
| any other return `T` | `throws -> T` | `fun ...(): T` | `fn ...(&self) -> Result<T, ModuleError>` | kind `function` |
| `void` | `Void` | `Unit` | `()` | `void` |
| a callback parameter | an event listener only | same | same | kind `event` |
| `ArrayBuffer` | not supported yet | same | same | — |

Swift records and enums are always `Sendable`; a record without `unknown` is also `Equatable`.
Member, parameter and enum-case names that are keywords are escaped: Swift and Kotlin backticks, Rust `r#`.
A record field named with a keyword is refused.

A record field that may be null may also be left out.
Every host's records already worked that way (Swift `Codable`, Rust `Option`), so a spec cannot ask for a field that is present but null.

The schema column is what the hosts wrote before specs, character for character.
Those strings feed the member signature hashes of OTA compatibility, so a module moved to a spec keeps its hashes.
`tests/native-specs/host-schema-before-specs.json` holds them; Share gained `copied` and Linking two members since.

`bake native types` reads the specs and writes `src/native.d.ts`.
For a module without a spec, `bake native types --schema` also reads a `native-modules.json`; today's hosts no longer write one.
The generated glue converts values field by field (`BakeNativeGenerated.field`), with no JSON text in the contract.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Scalars, records, enums, nullables and `Promise` map as the table says | `pnpm exec vitest run packages/core/native-specs.test.ts -t "sync, async, constants"` | `1 passed` | ✅ 2026-12-12 |
| E2 | Tagged unions map as the table says | `pnpm exec vitest run packages/core/native-specs.test.ts -t "tagged unions"` | `1 passed` | ✅ 2026-12-12 |
| E3 | Keywords are escaped per language | `pnpm exec vitest run packages/core/native-specs.test.ts -t "keyword names"` | `1 passed` | ✅ 2026-12-12 |
| E4 | Every first-party and brownfield spec gives the hosts' old schema strings | `pnpm exec vitest run packages/core/native-specs.test.ts -t "first-party and brownfield"` | `1 passed` | ✅ 2026-12-12 |
| E5 | The web names every spec type as the hosts do | `pnpm exec vitest run packages/core/native-args.test.ts` | `84 passed` | ✅ 2026-12-12 |
