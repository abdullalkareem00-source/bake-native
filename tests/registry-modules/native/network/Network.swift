// Network on iOS and macOS: Network.framework NWPathMonitor (closure-based, zero ObjC).
// Spec: Network.native.ts next to this file; bake build generates NetworkSpec. Copied into the
// app by `bake add network` (registry/modules/network); the app owns it.
#if canImport(BakeNativeApple)
import BakeNativeApple
#elseif canImport(BakeNativeKit)
import BakeNativeKit
#elseif canImport(BakeNativeAppKit)
import BakeNativeAppKit
#endif
import Foundation
import Network

/// `native.Network`: connectivity state and change notifications via `NWPathMonitor`.
public final class NetworkModule: NetworkSpec {
  private let queue = DispatchQueue(label: "bakenative.network.monitor", qos: .utility)

  public init() {}

  public func getState() async throws -> NetworkState {
    await withCheckedContinuation { (continuation: CheckedContinuation<NetworkState, Never>) in
      let monitor = NWPathMonitor()
      let lock = NSLock()
      var resumed = false
      monitor.pathUpdateHandler = { path in
        lock.lock()
        let shouldResume = !resumed
        resumed = true
        lock.unlock()
        guard shouldResume else { return }
        let state = Self.state(from: path)
        monitor.cancel()
        continuation.resume(returning: state)
      }
      monitor.start(queue: queue)
    }
  }

  public func onChange(emit: @escaping @Sendable (NetworkState) -> Void) throws -> BakeNativeSubscription {
    let monitor = NWPathMonitor()
    monitor.pathUpdateHandler = { path in
      emit(Self.state(from: path))
    }
    monitor.start(queue: queue)
    return BakeNativeSubscription {
      monitor.cancel()
    }
  }

  private static func state(from path: NWPath) -> NetworkState {
    let connected = path.status == .satisfied
    let connectionType: NetworkType
    if !connected {
      connectionType = .none
    } else if path.usesInterfaceType(.wifi) {
      connectionType = .wifi
    } else if path.usesInterfaceType(.cellular) {
      connectionType = .cellular
    } else if path.usesInterfaceType(.wiredEthernet) {
      connectionType = .ethernet
    } else if path.usesInterfaceType(.other) || path.usesInterfaceType(.loopback) {
      connectionType = .other
    } else {
      connectionType = .unknown
    }
    return NetworkState(
      isConnected: connected,
      isInternetReachable: connected,
      connectionType: connectionType
    )
  }
}
