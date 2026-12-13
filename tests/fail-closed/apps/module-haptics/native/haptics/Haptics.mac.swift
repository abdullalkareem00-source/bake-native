import AppKit
#if canImport(BakeNativeAppKit)
import BakeNativeAppKit
#elseif canImport(BakeNativeApple)
import BakeNativeApple
#endif

/// `native.Haptics`: trackpad feedback through `NSHapticFeedbackManager` on macOS (a no-op without
/// a Force Touch trackpad). Same JS surface as iOS.
public final class HapticsModule: HapticsSpec {
  public init() {}

  public var supported: Bool { true }
  public func impact(style: ImpactStyle?) { Self.perform(.generic) }
  public func notification(type: NotificationType?) { Self.perform(.levelChange) }
  public func selection() { Self.perform(.alignment) }

  /// Called on the JS thread: AppKit work hops to main.
  static func perform(_ pattern: NSHapticFeedbackManager.FeedbackPattern) {
    DispatchQueue.main.async { NSHapticFeedbackManager.defaultPerformer.perform(pattern, performanceTime: .now) }
  }
}
