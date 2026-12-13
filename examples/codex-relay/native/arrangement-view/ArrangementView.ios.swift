#if canImport(UIKit)
import UIKit
import BakeNativeKit

// Children retain their coordinates in the outer Bake tree. Moving a canvas between
// placements never destroys the content or its responder chain inside the pane.
@MainActor private final class PaneController: UIViewController {
  var changed: (() -> Void)?
  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    changed?()
  }
}

@MainActor
public final class ArrangementView: UIView, BakeNativeChildContainer {
  public var onCustomEvent: (@MainActor (String, String?) -> Void)?
  private let canvases = [UIView(), UIView()]
  private let panes = [PaneController(), PaneController()]
  private var controller: UIViewController?
  private var options: [String: Any] = [:]
  private var last: Data?
  private var queued = false
  private var observing: Bool { options["observeOnly"] as? Bool == true }
  private var overlay: Bool { options["arrangement"] as? String == "overlay" }

  public override init(frame: CGRect) {
    super.init(frame: frame)
    for pane in panes {
      pane.changed = { [weak self] in self?.schedule() }
      pane.view.clipsToBounds = true
    }
    if #available(iOS 17.0, *) {
      registerForTraitChanges([UITraitHorizontalSizeClass.self, UITraitVerticalSizeClass.self]) {
        (view: ArrangementView, _: UITraitCollection) in view.setNeedsLayout()
      }
    }
    // The iOS 27.1 SDK ships SwiftUI 8.0.85. UIKit can lack version metadata after import.
    #if canImport(SwiftUI, _version: 8.0.85) && os(iOS)
    if #available(iOS 27.1, *) {
      registerForTraitChanges(UITraitCollection.systemTraitsAffectingVerticalBarEdge) {
        (view: ArrangementView, _: UITraitCollection) in view.setNeedsLayout()
      }
    }
    #endif
  }
  public required init?(coder: NSCoder) { nil }

  public func contentView(forChildAt index: Int) -> UIView {
    guard !observing, canvases.indices.contains(index) else { return self }
    return canvases[index]
  }

  public func applyCustomPayload(_ payload: String) {
    guard let value = try? JSONSerialization.jsonObject(with: Data(payload.utf8)) as? [String: Any] else { return }
    options = value
    configure()
    setNeedsLayout()
  }

  public override func didMoveToWindow() {
    super.didMoveToWindow()
    last = nil
    setNeedsUpdateConstraints()
    if window == nil {
      controller?.willMove(toParent: nil)
      controller?.view.removeFromSuperview()
      controller?.removeFromParent()
      controller = nil
      return
    }
    configure()
    setNeedsLayout()
  }

  private func configure() {
    guard window != nil, !observing else { return }
    #if canImport(SwiftUI, _version: 8.0.85) && os(iOS)
    if #available(iOS 27.1, *) {
      var owner: UIResponder? = next
      while let current = owner, !(current is UIViewController) { owner = current.next }
      guard let parent = owner as? UIViewController else { return }
      let host: UIArrangementViewController
      if let existing = controller as? UIArrangementViewController {
        host = existing
      } else {
        host = UIArrangementViewController()
        controller = host
        parent.addChild(host)
        host.view.frame = bounds
        addSubview(host.view)
        host.didMove(toParent: parent)
        host.setViewController(panes[0], for: .primary, animated: false)
        host.setViewController(panes[1], for: .secondary, animated: false)
      }
      let axes: UIAxis
      switch options["axes"] as? String {
      case "horizontal": axes = .horizontal
      case "vertical": axes = .vertical
      default: axes = .both
      }
      if overlay { host.updateArrangement(.overlay.axes(axes), animated: false) }
      else { host.updateArrangement(.split.axes(axes), animated: false) }
    }
    #endif
  }

  public override func updateConstraints() {
    #if canImport(SwiftUI, _version: 8.0.85) && os(iOS)
    if #available(iOS 27.1, *) {
      // Track region changes even when a fold does not resize the view.
      _ = reservedRegions(kind: .division, options: .includeInactive)
      _ = reservedRegions(kind: .occlusion)
      schedule()
    }
    #endif
    super.updateConstraints()
  }

  public override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    guard !observing, overlay, !isHidden, alpha > 0.01, isUserInteractionEnabled, bounds.contains(point) else {
      return super.hitTest(point, with: event)
    }
    // UIKit's full-screen primary controller must not eat taps outside its Bake content.
    for canvas in canvases where !canvas.isHidden {
      if let hit = canvas.hitTest(convert(point, to: canvas), with: event), hit !== canvas { return hit }
    }
    return nil
  }

  public override func safeAreaInsetsDidChange() {
    super.safeAreaInsetsDidChange()
    setNeedsLayout()
  }
  public override func layoutSubviews() {
    super.layoutSubviews()
    controller?.view.frame = bounds
    schedule()
  }

  // Wait for both child view controllers to finish the same UIKit layout pass.
  private func schedule() {
    guard !queued else { return }
    queued = true
    DispatchQueue.main.async { [weak self] in
      self?.queued = false
      self?.publish()
    }
  }

  private func publish() {
    guard window != nil, !bounds.isEmpty else { return }
    let (system, divisions) = systemSnapshot(self)
    var first = bounds
    var second: CGRect? = overlay ? bounds : nil
    var parents = [self as UIView, self as UIView]
    if !observing {
      #if canImport(SwiftUI, _version: 8.0.85) && os(iOS)
      if #available(iOS 27.1, *), let host = controller as? UIArrangementViewController {
        host.view.layoutIfNeeded()
        parents = panes.map { $0.view! }
        first = parents[0].convert(parents[0].bounds, to: self)
        guard !first.isEmpty else { return }
        let visible = host.state(for: .secondary)?.isHidden == false && parents[1].window != nil
        second = visible ? parents[1].convert(parents[1].bounds, to: self) : nil
        if second?.isEmpty == true { second = nil }
      }
      #endif
      if controller == nil && !overlay {
        let axes = options["axes"] as? String
        let row = axes == "horizontal" || (axes != "vertical" && bounds.width >= bounds.height)
        let length = row ? bounds.width : bounds.height
        if length >= 600 {
          let split = bounds.divided(atDistance: length / 2, from: row ? .minXEdge : .minYEdge)
          first = split.slice
          second = split.remainder
        }
      }
      if let other = second, first.intersection(other).isEmpty {
        let edge = options["primaryEdge"] as? String
        let row = abs(first.midX - other.midX) > abs(first.midY - other.midY)
        let reverse = row ? ((edge == "trailing") != (effectiveUserInterfaceLayoutDirection == .rightToLeft)) : edge == "bottom"
        if reverse != (row ? first.midX > other.midX : first.midY > other.midY) {
          second = first
          first = other
          parents.swapAt(0, 1)
        }
      }
      for index in [1, 0] {
        let canvas = canvases[index]
        let owner = parents[index]
        if canvas.superview !== owner { owner.addSubview(canvas) }
        let frame = index == 0 ? first : second ?? .zero
        canvas.isHidden = frame.isEmpty
        canvas.frame = convert(frame, to: owner)
        canvas.bounds = frame
      }
    }
    let split = second.map { other in
      first.intersection(other).isEmpty && divisions.contains { region in
        if region.height >= region.width {
          return min(first.midX, other.midX) < region.midX && max(first.midX, other.midX) > region.midX
        }
        return min(first.midY, other.midY) < region.midY && max(first.midY, other.midY) > region.midY
      }
    } ?? false
    let value: [String: Any] = ["system": system, "primary": paneRect(first),
      "secondary": second.map(paneRect) as Any? ?? NSNull(), "hingeSplit": split]
    guard options["mounted"] as? Bool == true, let onCustomEvent,
          let data = try? JSONSerialization.data(withJSONObject: value, options: .sortedKeys), data != last,
          let packet = try? JSONSerialization.data(withJSONObject: ["snapshot": String(decoding: data, as: UTF8.self)])
    else { return }
    last = data
    onCustomEvent("geometry", String(decoding: packet, as: UTF8.self))
  }
}
#endif
