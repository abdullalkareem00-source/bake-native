# Native module registry: per-root handlers by name

> **TL;DR** Each root view owns its native modules. On iOS and Android the host registers handlers by module name on that root before the bundle loads. JS then calls `native.<Module>.<fn>(...)`, and `hasNative` sees the built-ins plus that root's names.

Status: Done · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

JS needs to call app code (an order screen, analytics) and the host needs to push events back.
Two screens may embed two roots with different modules, so nothing may be process-global.
The earlier typed, sealed registry (`BakeNativeView(modules:)`, `BakeNativeModules`, Rust `Modules`) was removed with the legacy hosts in commits `297b3a75d` and `fbb33302e`.

## Decision

We register modules per root, by name, on the view that runs the bundle. Specs still declare them ([native-module-specs.md](native-module-specs.md)); the [guide](../content/docs/guides/native-modules.mdx) has full examples.

| Host | Register | Native → JS |
|---|---|---|
| iOS (`BakeNativeKit`) | `registerModule(_:handler:)` (sync, `@MainActor`), `registerAsyncModule` (`Result<String, Error>`), `registerModuleConstants` | `sendEvent(_:payload:)`, `sendEvent(_:json:)` |
| Android | `registerModule(name) { method, argsJson -> }`, `registerAsyncModule` (resolve / reject), `registerModuleConstants` | `sendEvent(name, payloadJson)` |
| Desktop (GPUI, macOS and Windows) | one `set_module_handler(DesktopModuleHandler)` sees every call before the built-ins: returns `Sync`, `AsyncPending` or `Unhandled`; no name list | host events |

```swift
let root = BakeNativeRootView()
root.registerModule("OrderScreen") { [weak self] method, argsJson in
  guard method == "setTip", let data = argsJson.data(using: .utf8),
        let args = try? JSONSerialization.jsonObject(with: data) as? [Any],
        let n = args.first as? Int else { return "null" }
  self?.setTip(n)
  return "null"
}
root.loadBundle(baked: baked, bundle: hbc)
```

- **JSON in, JSON out.** A handler gets the method name and the arguments as a JSON array string, and returns a JSON string.
  A sync handler that returns `nil` falls through to an async handler of the same name, else JS gets `null`.

- **Layers.** Host built-ins (`Platform`, `Clipboard`, `Linking`, `Share`, `Storage`, `Haptics`, `BakeDialogs`, `HttpStream`, `Crypto`, `Keyboard`) < the root's own registrations.
- **Before the bundle.** Register before `loadBundle`: the bootstrap prelude injects the registered names, and `hasNative` reads that list.
- **Dependencies.** A handler is a closure: it captures its screen or Activity, weakly when the root must not keep it alive.
- **Activity re-creation.** Registrations live on the `BakeNativeRootView` instance. A re-created Activity builds a new view and registers again.
- **JS → native only through a module.** `host.emit` is gone: a build error (`host-emit`) and a type error (`emit?: never`). Use `native.OrderScreen.setTip(2)`.
- **Native → JS stays a host event.** JS subscribes with `host.on(name, handler)`.

| Tier | Examples | How it is wired |
|---|---|---|
| Built-in | `fetch`, `<img>`, `<video>` | runtime; `fetch` rides the built-in `HttpStream` module (URLSession on iOS) |
| First- and third-party | `bake add` modules | the app owns the copied spec and code; the build regenerates the glue, but no host consumes it, and the generated `<Name>Spec` bases are gone ([build page](native-module-registry/generated-registration.md)). Today a module that is not a host built-in is a hand-written `registerModule` closure that parses its own JSON |
| App and brownfield | `OrderScreen`, `Analytics` | the host registers them on each root |

The build side (`requires.nativeModules`, the generated `BakeNativeBundleModules`, the boot-check rule) is on [generated-registration.md](native-module-registry/generated-registration.md). Embedding a root as one section of a native screen is on [fits-content.md](native-module-registry/fits-content.md).

## Alternatives

| Option | Why not |
|---|---|
| Typed registry sealed per root, filled by generated `root(...)` | removed with the legacy hosts; the generator still emits it (see the build page) |
| Process-wide module globals | two roots on one screen would share modules they do not own |
| `host.emit(name, payload)` for JS → native | untyped and invisible to `requires`; replaced by a module call |

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | The iOS host's public module API is what this page names | `node tools/check-swift-api.ts` | `86 public symbols, as listed`, exit 0 | ✅ 2026-12-12 |
| E2 | iOS registers by name, per root | `grep -n "registerModule\|registerAsyncModule\|registerModuleConstants\|sendEvent" native/swift-public-api.txt` | 5 lines, all on `BakeNativeRootView` | ✅ 2026-12-12 |
| E3 | Android registers by name, per root, in JSON | `grep -n "BakeNativeRootView.registerModule(name\|BakeNativeRootView.sendEvent(" native/android/kotlin-public-api.txt` | line 86 `(method: String, argsJson: String) -> String?`; line 89 `payloadJson: String` | ✅ 2026-12-12 |
| E4 | `hasNative` sees built-ins plus registered names | `native/uikit/Sources/BakeUIKitHost.swift:145` and `native/uikit/Sources/BakeNativeRootView.swift:1562` | `registeredModuleNames` = `builtinModuleNames` ∪ registered; the prelude puts them in the `allowed` set that the `native` Proxy's `has` reads | ✅ 2026-12-12, read |
| E5 | `host.emit` fails the build | `pnpm exec vitest run packages/core/fail-closed.test.ts -t "host.emit is removed"` | `1 passed` | ✅ 2026-12-12 |
| E6 | The old registry types are gone | `grep -c "BakeNativeModuleRegistry\|BakeNativeView\b\|BakeNativeSurface" native/swift-public-api.txt` | `0` | ✅ 2026-12-12 |

## Risks

| Risk | Signal | Response |
|---|---|---|
| A name typo in `registerModule` | `hasNative` false, call throws `E_UNKNOWN_MODULE` | generate the registration from the spec (see the build page) |
| A handler keeps its screen alive | the Activity or controller leaks after close | capture it weakly |
