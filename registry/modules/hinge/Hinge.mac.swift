#if os(macOS)
#if canImport(BakeNativeApple)
import BakeNativeApple
#elseif canImport(BakeNativeKit)
import BakeNativeKit
#elseif canImport(BakeNativeAppKit)
import BakeNativeAppKit
#endif
public final class HingeModule: HingeSpec, Sendable {
  public init() {}
  public func isAvailable() throws -> Bool { false }
  public func getState() throws -> HingeState? { nil }
  public func onChange(emit: @escaping @Sendable (HingeState?) -> Void) throws -> BakeNativeSubscription {
    BakeNativeSubscription {}
  }
}
#endif
