#if canImport(UIKit)
@testable import BakeNativeKit
import Foundation
import UIKit
import XCTest

/// A `<Host>` with no CSS height (examples/ui: `<Host style={{ padding: 16 }}>`) is as tall as its
/// SwiftUI content, as the web's Host div is as tall as its children (packages/octane/src/ui/swift-host.tsrx:
/// "The `swiftui-host` has no CSS size: it is as tall as its content"). The Brownfield Universal UI
/// row drew a 0-tall host: SwiftUI centred the overflowing content on that line, so it sat under
/// the navigation bar and no touch reached it.
final class SwiftUIHostSizeTests: XCTestCase {
  @MainActor
  func testAHostWithoutHeightIsAsTallAsItsContent() {
    let js = """
      var root = __bn.root();
      var host = __bn.createCustom(5); // BAKE_CUSTOM_TYPE_SWIFTUI, no CSS size
      __bn.customPayload(host, JSON.stringify({
        id: 1, kind: "host", props: {}, text: "",
        children: [{
          id: 2, kind: "vstack", props: { alignment: "leading", spacing: 16 }, text: "",
          children: [
            { id: 3, kind: "text", props: {}, text: "Settings", children: [] },
            { id: 4, kind: "text", props: {}, text: "Notifications", children: [] },
            { id: 5, kind: "text", props: {}, text: "Remember me", children: [] }
          ]
        }]
      }));
      __bn.insert(root, host, null);
      __bn.commit();
    """
    let root = BakeNativeRootView(frame: CGRect(x: 0, y: 0, width: 393, height: 852))
    root.loadBundle(baked: nil, bundle: Data(js.utf8), initialSize: CGSize(width: 393, height: 852), deferHermes: false)
    defer { root.destroy() }
    let deadline = Date().addingTimeInterval(2)
    var hostView: BakeSwiftUIHostView?
    while Date() < deadline {
      root.layoutIfNeeded()
      hostView = findHost(in: root)
      if let h = hostView, h.frame.height > 0 { break }
      RunLoop.main.run(until: Date().addingTimeInterval(0.02))
    }
    guard let hostView else { return XCTFail("no BakeSwiftUIHostView") }
    let content = SUIMeasure.size(of: hostView.model.root, width: Double(hostView.bounds.width))
    XCTAssertGreaterThan(content.height, 40, "three lines of text")
    XCTAssertEqual(hostView.frame.width, 393, accuracy: 0.5)
    XCTAssertEqual(hostView.frame.height, content.height, accuracy: 0.5, "the host is as tall as its content")
  }

  @MainActor
  private func findHost(in view: UIView) -> BakeSwiftUIHostView? {
    if let h = view as? BakeSwiftUIHostView { return h }
    for sub in view.subviews {
      if let h = findHost(in: sub) { return h }
    }
    return nil
  }
}
#endif
