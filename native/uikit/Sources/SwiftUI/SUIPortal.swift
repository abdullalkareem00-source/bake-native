import SwiftUI
#if canImport(UIKit)
import UIKit
package typealias SUIPlatformView = UIView
#else
import AppKit
package typealias SUIPlatformView = NSView
#endif

/// What a renderer provides for `BakeView`: a container view holding the page content of an
/// BakeView node, and that content's size when laid out at a width.
@MainActor package protocol SUIPortalProvider: AnyObject {
  func portalContainer(_ id: Int) -> SUIPlatformView
  /// Lays the BakeView's content out `width` wide (and syncs its views); returns its size.
  func portalSize(_ id: Int, width: CGFloat) -> CGSize
}

/// An BakeView in the SwiftUI tree: the renderer's container, as tall as its CSS content at the
/// width SwiftUI proposes (so a ScrollView scrolls it and a NavigationStack's large title
/// collapses over it, as over any SwiftUI content).
#if canImport(UIKit)
struct SUIBakeView: UIViewRepresentable {
  let id: Int
  let version: Int
  weak var provider: SUIPortalProvider?

  func makeUIView(context: Context) -> UIView { provider?.portalContainer(id) ?? UIView() }
  func updateUIView(_ v: UIView, context: Context) {}

  func sizeThatFits(_ proposal: ProposedViewSize, uiView: UIView, context: Context) -> CGSize? {
    let w = proposal.width ?? uiView.window?.bounds.width ?? 390
    guard w.isFinite, w > 0 else { return nil }
    return provider?.portalSize(id, width: w)
  }
}
#else
struct SUIBakeView: NSViewRepresentable {
  let id: Int
  let version: Int
  weak var provider: SUIPortalProvider?

  func makeNSView(context: Context) -> NSView { provider?.portalContainer(id) ?? NSView() }
  func updateNSView(_ v: NSView, context: Context) {}

  func sizeThatFits(_ proposal: ProposedViewSize, nsView: NSView, context: Context) -> CGSize? {
    let w = proposal.width ?? nsView.window?.contentLayoutRect.width ?? 600
    guard w.isFinite, w > 0 else { return nil }
    return provider?.portalSize(id, width: w)
  }
}
#endif
