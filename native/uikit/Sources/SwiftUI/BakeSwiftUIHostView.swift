#if canImport(UIKit)
import SwiftUI
import UIKit

/// Hosts a `@bake-native/react/ui/swift-ui` `<Host>` subtree inside a `UIHostingController`,
/// parented to the nearest content `UIViewController` so sheets, menus, navigation stacks, and
/// tab bars present and behave identically to a native SwiftUI app.
@MainActor
final class BakeSwiftUIHostView: UIView {
  let model = SUIModel(root: SUINode(id: 0, kind: "host"))
  var onSwiftUIEvent: (@MainActor (_ targetId: Int, _ event: String, _ envelope: [String: Any]) -> Void)?
  var onIntrinsicSize: (@MainActor (_ width: CGFloat, _ height: CGFloat) -> Void)?

  private var lastPayload: String?
  private var lastIntrinsicSize: CGSize = .zero
  private var lastMeasuredWidth: CGFloat?
  private var matchContentsHorizontal: Bool = false

  private lazy var hosting: UIHostingController<SUIHostContent> = {
    let h = UIHostingController(rootView: SUIHostContent(model: model))
    h.view.backgroundColor = .clear
    if #available(iOS 16.4, *) {
      h.safeAreaRegions = []
    }
    return h
  }()

  override init(frame: CGRect) {
    super.init(frame: frame)
    backgroundColor = .clear
    model.send = { [weak self] id, type, payload in
      guard let self else { return }
      let envelope: [String: Any] = [
        "event": type,
        "payload": payload,
      ]
      self.onSwiftUIEvent?(id, type, envelope)
    }
    addSubview(hosting.view)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { fatalError("init(coder:) unused") }

  func applyPayload(_ json: String) {
    guard json != lastPayload else { return }
    lastPayload = json
    guard let root = SUINode.from(json: json) else { return }

    let (mcActive, mcHoriz, _) = Self.parseMatchContents(root)
    matchContentsHorizontal = mcHoriz

    if #available(iOS 16.4, *) {
      let targetRegions: SafeAreaRegions = (!mcActive && Self.wantsSafeArea(root)) ? .all : []
      if hosting.safeAreaRegions != targetRegions {
        hosting.safeAreaRegions = targetRegions
      }
    }

    model.update(root)
    // A Host with no CSS height is as tall as its content, as the web's Host div is
    // (packages/octane/src/ui/swift-host.tsrx); a CSS height overrides the size reported here.
    measureAndReportIntrinsicSize(for: root)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    if hosting.view.frame != bounds {
      hosting.view.frame = bounds
    }
    if !matchContentsHorizontal && bounds.width >= 1 {
      let prevW = lastMeasuredWidth ?? 0
      if abs(bounds.width - prevW) > 0.5 {
        measureAndReportIntrinsicSize(for: model.root)
      }
    }
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    guard window != nil else {
      if hosting.parent != nil {
        hosting.willMove(toParent: nil)
        hosting.removeFromParent()
      }
      return
    }
    guard let vc = parentController(), hosting.parent !== vc else { return }
    if hosting.parent != nil {
      hosting.willMove(toParent: nil)
      hosting.removeFromParent()
    }
    vc.addChild(hosting)
    hosting.didMove(toParent: vc)
  }

  private func measureAndReportIntrinsicSize(for root: SUINode) {
    let constrainedWidth: Double? = if matchContentsHorizontal {
      nil
    } else if bounds.width >= 1 {
      Double(bounds.width)
    } else {
      nil
    }
    let measured = SUIMeasure.size(of: root, width: constrainedWidth)
    let reportedWidth = constrainedWidth.map { CGFloat($0) } ?? measured.width
    let size = CGSize(width: reportedWidth, height: measured.height)
    lastMeasuredWidth = constrainedWidth.map { CGFloat($0) }
    guard size.width > 0, size.height > 0, size != lastIntrinsicSize else { return }
    lastIntrinsicSize = size
    onIntrinsicSize?(size.width, size.height)
  }

  private static func parseMatchContents(_ root: SUINode) -> (active: Bool, horizontal: Bool, vertical: Bool) {
    switch root["matchContents"] {
    case .bool(true)?:
      return (true, true, true)
    case .bool(false)?:
      return (false, false, false)
    case .object(let obj)?:
      let h = obj["horizontal"]?.bool ?? false
      let v = obj["vertical"]?.bool ?? false
      return (h || v, h, v)
    case nil:
      // Universal UI `<Host>` omits `matchContents` unless the author opts out; non-scene roots
      // (stacks/controls) must measure their vertical intrinsic height so Taffy does not collapse
      // the host to 0 pt and push SwiftUI's centered content into the status/navigation bar.
      return wantsSafeArea(root) ? (false, false, false) : (true, false, true)
    default:
      return (false, false, false)
    }
  }

  /// Full-bleed SwiftUI scene containers (`NavigationStack`, `TabView`, `Form`, `List`) need
  /// UIKit's container & keyboard safe areas when mounted edge-to-edge under status bars or the
  /// Dynamic Island; when `BakeNativeRootView` is already inside `safeAreaLayoutGuide`, this
  /// view's own `safeAreaInsets` are `.zero` so no double-insetting occurs.
  private static func wantsSafeArea(_ root: SUINode) -> Bool {
    func containsScene(_ node: SUINode) -> Bool {
      switch node.kind {
      case SUIKind.navigationstack.rawValue,
           SUIKind.tabview.rawValue,
           SUIKind.form.rawValue,
           SUIKind.list.rawValue:
        return true
      default:
        return node.children.contains(where: containsScene)
      }
    }
    return containsScene(root)
  }

  /// The nearest content view controller up the responder chain (not a container's chrome).
  private func parentController() -> UIViewController? {
    var r: UIResponder? = next
    while let x = r {
      if let vc = x as? UIViewController, !(vc is UINavigationController), !(vc is UITabBarController) {
        return vc
      }
      r = x.next
    }
    return nil
  }
}
#endif
