#if canImport(UIKit)
import CBakeNativeRust

extension bake_sticky_constraint {
  func offsetForScroll(_ scrollX: Float, _ scrollY: Float, _ vpW: Float, _ vpH: Float) -> (Float, Float) {
    if edge_mask & 16 != 0 { return (scrollX, scrollY) }
    var cx: Float = 0
    var cy: Float = 0
    if (edge_mask & 1) != 0 {
      let desiredY = scrollY + inset_top
      let maxY = max(limit_y + limit_h - flow_h, flow_y)
      let clamped = min(max(desiredY, flow_y), maxY)
      cy = clamped - flow_y
    } else if (edge_mask & 4) != 0 {
      let desiredY = scrollY + vpH - inset_bottom - flow_h
      let minY = min(limit_y, flow_y)
      let clamped = min(max(desiredY, minY), flow_y)
      cy = clamped - flow_y
    }
    if (edge_mask & 8) != 0 {
      let desiredX = scrollX + inset_left
      let maxX = max(limit_x + limit_w - flow_w, flow_x)
      let clamped = min(max(desiredX, flow_x), maxX)
      cx = clamped - flow_x
    } else if (edge_mask & 2) != 0 {
      let desiredX = scrollX + vpW - inset_right - flow_w
      let minX = min(limit_x, flow_x)
      let clamped = min(max(desiredX, minX), flow_x)
      cx = clamped - flow_x
    }
    return (cx, cy)
  }
}
#endif
