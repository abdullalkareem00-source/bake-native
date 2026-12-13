# What each language gets from a native module spec

> **TL;DR** From `Share.native.ts` the generator writes a Swift `protocol ShareSpec`, a Kotlin `abstract class ShareSpec`, a Rust `trait ShareSpec` and the glue. The author writes one plain class or type. JS imports `Share` from the spec itself.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

An author implements a module in Swift, Kotlin or Rust and must know which part is generated and which is theirs.
The examples use the registry's [Share spec](../../../registry/modules/share/Share.native.ts) and `OrderScreen`, a brownfield module with a dependency.
Part of [Native module specs](../native-module-specs.md).

No host runtime runs these contracts today; the main page says what hosts run instead.

## Decision

Generated files are never edited; `bake native gen` prints the same output for the same spec.

```swift
// Generated: ShareSpec.swift (records, enums, the protocol; glue in an extension)
public enum ShareAction: String, BakeNativeEnum, Sendable { case shared, dismissed, copied }
public struct ShareContent: BakeNativeValueConvertible, Sendable, Equatable { public var title: String? /* text, url */ }
public protocol ShareSpec: BakeNativeModule {
  /// - Throws: `E_ARGUMENT`: nothing to share (no text and no url)
  func share(data: ShareContent) async throws -> ShareOutcome
}

// Written by the author
final class ShareModule: ShareSpec {
  @MainActor func share(data: ShareContent) async throws -> ShareOutcome { /* present the sheet */ }
}
final class OrderScreenModule: OrderScreenSpec {
  private weak var screen: OrderViewController?
  init(screen: OrderViewController) { self.screen = screen }  // its dependency
  func setTip(dollars: Int) throws {  // sync: on the JS thread; queue UI work, do not wait
    DispatchQueue.main.async { [weak self] in MainActor.assumeIsolated { self?.screen?.setTip(dollars) } }
  }
}
```

```kotlin
// Generated: ShareSpec.kt
data class ShareContent(val title: String? = null, val text: String? = null, val url: String? = null)
enum class ShareAction(val raw: String) { SHARED("shared"), DISMISSED("dismissed"), COPIED("copied") }
abstract class ShareSpec : BakeNativeSpecModule("Share") {
    abstract suspend fun share(data: ShareContent): ShareOutcome
    final override fun members(): List<BakeNativeMember> = listOf(/* generated glue */)
}

// Written by the author
class ShareModule(private val context: Context) : ShareSpec() {
    override suspend fun share(data: ShareContent): ShareOutcome = withContext(Dispatchers.Main) { TODO() }
}
class OrderScreenModule(private val activity: OrderActivity) : OrderScreenSpec() {
    override fun setTip(dollars: Long) { activity.runOnUiThread { activity.setTip(dollars) } }
}
```

```rust
// Generated: share_spec.rs (js_enum!, js_record!, the trait, the glue)
pub trait ShareSpec: Send + Sync + 'static {
    /// Called on a worker thread; the promise settles with the result.
    fn share(&self, data: ShareContent) -> Result<ShareOutcome, ModuleError>;
}
pub fn share_module<T: ShareSpec>(module: T) -> Arc<dyn NativeModule>;

// Written by the author: its dependencies are its fields
pub struct WinShare { window: HWND }
impl ShareSpec for WinShare {
    fn share(&self, data: ShareContent) -> Result<ShareOutcome, ModuleError> { todo!() }
}
```

```ts
import { Share } from '../native/share/Share.native';

const { action } = await Share.share({ title: 'BakeNative', url: 'https://bake-native.com' });
```

`bake build` loads the spec through `nativeSpecModules` as `export const Share = /* @__PURE__ */ (() => native.Share)();`.
Tree-shaking, first-screen baking, `hasNative` guards, per-module linking and OTA member signatures then work as for `native.Share`.
Code that uses `native.Share`, or a brownfield host without local specs, gets its types from `declare module '@bake-native/core'` and `bake native types`.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Swift, Kotlin and Rust contracts have the shapes above | `pnpm exec vitest run packages/core/native-specs.test.ts -t "sync, async, constants"` | `1 passed` (asserts `protocol MSpec: BakeNativeModule`, `abstract class MSpec : BakeNativeSpecModule("M")`, `pub trait MSpec`) | ✅ 2026-12-12 |
| E2 | The spec import becomes a pure lazy binding | `packages/core/src/build-bundle.ts:295` | `export const ${spec.name} = /* @__PURE__ */ (() => native.${spec.name})();` | ✅ 2026-12-12 |
| E3 | Call-site tracking sees through that binding | `packages/core/src/native-bundle.ts:32` | a comment: it unwraps `(() => native.<Name>)()` emitted by `nativeSpecModules` | ✅ 2026-12-12 |
| E4 | The generated Share contract compiles on a host | `bake build` of an app that links `registry/modules/share`, per host | the app builds | ⏳ not run: builds are out of scope here, and no host runtime defines `BakeNativeModule` ([main page](../native-module-specs.md), E4) |
