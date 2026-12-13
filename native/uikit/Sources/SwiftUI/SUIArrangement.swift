import SwiftUI

struct SUIArrangement: View {
  let node: SUINode
  let model: SUIModel

  private var axes: Axis.Set {
    switch node.string("axes") {
    case "horizontal": .horizontal
    case "vertical": .vertical
    default: [.horizontal, .vertical]
    }
  }

  @ViewBuilder var body: some View {
    // The iOS 27.1 SDK ships SwiftUI 8.0.85. UIKit can lack version metadata after import.
    #if canImport(SwiftUI, _version: 8.0.85) && os(iOS)
    if #available(iOS 27.1, *) {
      let content = SwiftUI.ArrangementView {
        if let first = node.children.first { SUIElement(node: first, model: model) }
      } secondary: {
        if let second = node.children.dropFirst().first { SUIElement(node: second, model: model) }
      }
      if node.string("arrangement") == "overlay" {
        content.arrangementViewStyle(.overlay.axes(axes))
      } else {
        content.arrangementViewStyle(.split.axes(axes))
      }
    } else { fallback }
    #else
    fallback
    #endif
  }

  @ViewBuilder private var fallback: some View {
    if node.string("arrangement") == "overlay" {
      ZStack { SUIChildren(nodes: Array(node.children.prefix(2).reversed()), model: model) }
    } else if axes == .vertical {
      VStack { SUIChildren(nodes: node.children, model: model) }
    } else {
      HStack { SUIChildren(nodes: node.children, model: model) }
    }
  }
}
