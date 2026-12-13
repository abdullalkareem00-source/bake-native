#if canImport(UIKit)
#if canImport(BakeNativeKit)
import BakeNativeKit
#elseif canImport(BakeNativeApple)
import BakeNativeApple
#endif
import UIKit

/// `native.Haptics` (spec: Haptics.native.ts next to this file; bake build generates HapticsSpec).
public final class HapticsModule: HapticsSpec {
  public init() {}

  // Read on the JS thread (no UIKit here); the generators are no-ops without a Taptic Engine.
  public var supported: Bool { true }

  // Called on the JS thread: UIKit work hops to main, without waiting for it.
  public func impact(style: ImpactStyle?) {
    let s = style ?? .medium
    DispatchQueue.main.async {
      let feedback: UIImpactFeedbackGenerator.FeedbackStyle = switch s {
      case .light: .light
      case .medium: .medium
      case .heavy: .heavy
      case .soft: .soft
      case .rigid: .rigid
      }
      UIImpactFeedbackGenerator(style: feedback).impactOccurred()
    }
  }

  public func notification(type: NotificationType?) {
    let t = type ?? .success
    DispatchQueue.main.async {
      let feedback: UINotificationFeedbackGenerator.FeedbackType = switch t {
      case .success: .success
      case .warning: .warning
      case .error: .error
      }
      UINotificationFeedbackGenerator().notificationOccurred(feedback)
    }
  }

  public func selection() { DispatchQueue.main.async { UISelectionFeedbackGenerator().selectionChanged() } }
}
#endif
