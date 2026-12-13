#if canImport(UIKit)
import UIKit

/// Configure a UIKit transition before push, or supply a native animator for each direction.
@MainActor
public enum BakeScreenTemplate {
  case configure(@MainActor (BakeNativeRootView, UIViewController, UIViewController, [String: Any]) -> Void)
  case animator(@MainActor (UINavigationController.Operation, UIViewController, UIViewController, [String: Any]) -> (any UIViewControllerAnimatedTransitioning)?)

  static let builtIns: [String: BakeScreenTemplate] = [
    "default": .configure { _, _, _, _ in },
    "zoom": .configure { root, _, destination, context in
      guard #available(iOS 18.0, *), let source = context["sourceId"] as? String,
            root.transitionSource(id: source)?.window != nil else { return }
      let target = context["destinationId"] as? String ?? source
      let options = UIViewController.Transition.ZoomOptions()
      options.alignmentRectProvider = { [weak root, weak page = destination.view] _ in
        guard let page, let image = root?.transitionSource(id: target), image.isDescendant(of: page) else { return nil }
        return image.convert(image.bounds, to: page)
      }
      destination.preferredTransition = .zoom(options: options) { [weak root] _ in
        root?.transitionSource(id: source)
      }
    },
  ]
}
#endif
