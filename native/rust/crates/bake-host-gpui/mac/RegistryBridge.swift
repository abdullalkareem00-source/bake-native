import AppKit
import CBakeNativeRust

// GPUI currently has no launch URL, matching the desktop Linking built-in.
enum BakeNativeLinking {
  static let initialURL: URL? = nil
  static let initialURLString = InitialURL()
  struct InitialURL { func get() -> String? { initialURL?.absoluteString } }
}

private final class RegistryModule {
  let members: [BakeNativeMember]
  var subscriptions: [Int: BakeNativeSubscription] = [:]

  init(_ module: any BakeNativeModule) { members = module.bakeNativeMembers }
  deinit { for subscription in subscriptions.values { subscription.cancel() } }
}

@_cdecl("bake_mac_module_create")
@MainActor func createModule(_ index: Int) -> UnsafeMutableRawPointer {
  Unmanaged.passRetained(RegistryModule(registryModule(index))).toOpaque()
}

@_cdecl("bake_mac_module_release")
func releaseModule(_ module: UnsafeMutableRawPointer) {
  Unmanaged<RegistryModule>.fromOpaque(module).release()
}

typealias Deliver = @convention(c) (UnsafeMutableRawPointer, OpaquePointer?, Bool) -> Void
typealias Release = @convention(c) (UnsafeMutableRawPointer) -> Void

// One Rust callback lives exactly as long as the promise or subscription that owns it.
private final class Callback: @unchecked Sendable {
  let context: UnsafeMutableRawPointer
  let deliver: Deliver
  let release: Release

  init(_ context: UnsafeMutableRawPointer, _ deliver: @escaping Deliver, _ release: @escaping Release) {
    self.context = context
    self.deliver = deliver
    self.release = release
  }

  deinit { release(context) }

  func send(_ value: Any?, failed: Bool = false) {
    let raw = BakeJsiValueCodec.toRaw(value)
    defer { bake_jsi_value_free(raw) }
    deliver(context, raw, failed)
  }
}

// The generated Swift and Rust tables share spec member order. GPUI calls them on the UI thread.
@_cdecl("bake_mac_module_call")
@MainActor func callModule(
  _ module: UnsafeMutableRawPointer, _ index: Int, _ raw: OpaquePointer?,
  _ context: UnsafeMutableRawPointer?, _ deliver: @escaping Deliver, _ release: @escaping Release,
  _ failed: UnsafeMutablePointer<Bool>
) -> OpaquePointer? {
  let state = Unmanaged<RegistryModule>.fromOpaque(module).takeUnretainedValue()
  let member = state.members[index]
  let args = BakeJsiValueCodec.toSwift(raw) as? [Any] ?? []
  let callback = context.map { Callback($0, deliver, release) }
  do {
    if let call = member.call { return BakeJsiValueCodec.toRaw(try call(args)) }
    if let value = member.value { return BakeJsiValueCodec.toRaw(value()) }
    if let call = member.callAsync, let callback {
      try call(args, BakeNativePromiseHandle { result in
        switch result {
        case .success(let value): callback.send(value)
        case .failure(let error): callback.send(error.localizedDescription, failed: true)
        }
      })
    } else if let subscribe = member.subscribe {
      state.subscriptions.removeValue(forKey: index)?.cancel()
      if let callback {
        state.subscriptions[index] = try subscribe { callback.send($0) }
      }
    }
    return nil
  } catch {
    failed.pointee = true
    return BakeJsiValueCodec.toRaw(error.localizedDescription)
  }
}
