#if canImport(UIKit)
import BakeNativeKit
import UIKit

/// Registry view entry for `CameraView`.
/// `BakeUIKitHost` provides the built-in AVFoundation QR/camera host view for
/// `BakeNativeCustomViewRegistry.typeId(for: "CameraView")`; apps that want to
/// customize camera behavior can replace this class and call
/// `BakeNativeCustomViewRegistry.shared.register(name: "CameraView") { CameraViewView() }`.
@MainActor
public final class CameraViewView: UIView, BakeNativeCustomView {
  public var onCustomEvent: (@MainActor (_ event: String, _ payloadJson: String?) -> Void)?
  private var lastPayload: String = ""

  public func applyCustomPayload(_ payload: String) {
    lastPayload = payload
  }
}
#endif
