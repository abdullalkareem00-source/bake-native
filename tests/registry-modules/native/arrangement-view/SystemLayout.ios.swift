#if canImport(UIKit)
import UIKit

func paneRect(_ rect: CGRect) -> [String: Any] {
  ["x": rect.minX, "y": rect.minY, "width": rect.width, "height": rect.height]
}

@MainActor
func systemSnapshot(_ view: UIView) -> (layout: [String: Any], divisions: [CGRect]) {
  let area = view.bounds
  let safe = view.safeAreaInsets
  var folds: [[String: Any]] = []
  var divisions: [CGRect] = []
  var occlusions: [[String: Any]] = []
  var bar: Any = NSNull()
  // The iOS 27.1 SDK ships SwiftUI 8.0.85. UIKit can lack version metadata after import.
  #if canImport(SwiftUI, _version: 8.0.85) && os(iOS)
  if #available(iOS 27.1, *) {
    switch view.traitCollection.verticalBarEdge {
    case .leading: bar = "leading"
    case .trailing: bar = "trailing"
    default: break
    }
    for region in view.reservedRegions(kind: .division, options: .includeInactive) {
      let full = region.frame
      let local = area.intersection(full)
      guard !local.isEmpty else { continue }
      var fold = paneRect(local)
      fold["window"] = paneRect(view.convert(full, to: nil))
      fold["orientation"] = full.height >= full.width ? "vertical" : "horizontal"
      fold["state"] = NSNull()
      fold["separating"] = region.isActive
      folds.append(fold)
      if region.isActive { divisions.append(local) }
    }
    for region in view.reservedRegions(kind: .occlusion) where region.isActive {
      let local = area.intersection(region.frame)
      if !local.isEmpty { occlusions.append(paneRect(local)) }
    }
  }
  #endif
  return ([
    "width": area.width, "height": area.height,
    "safeArea": ["top": safe.top, "right": safe.right, "bottom": safe.bottom, "left": safe.left],
    "horizontalSizeClass": view.traitCollection.horizontalSizeClass == .regular ? "regular" : "compact",
    "verticalBarEdge": bar, "folds": folds, "occlusions": occlusions,
  ], divisions)
}
#endif
