#if canImport(UIKit)
import BakeNativeKit
import UIKit

/// Registry view entry for `WebView`.
/// `BakeUIKitHost` provides the built-in WKWebView host view for
/// `BakeNativeCustomViewRegistry.typeId(for: "WebView")`; apps can customize and register this view.
@MainActor
public final class WebViewView: UIView, BakeNativeCustomView {
  public var onCustomEvent: (@MainActor (_ event: String, _ payloadJson: String?) -> Void)?
  private var lastPayload: String = ""

  public func applyCustomPayload(_ payload: String) {
    lastPayload = payload
  }
}
#endif
