// The Apple implementation of the Swatch view (native/views/Swatch.view.json): a layer-backed
// view filled with the color. The generated base (SwatchViewSpec) does the rest: the typed props,
// the event writer, the command entry points and the registration (BakeNativeAppViews).
import BakeNativeNativeViews
import BakeNativeAppViewSwatchSpec
#if canImport(UIKit)
import UIKit
#else
import AppKit
#endif

public final class SwatchFill: BakeNativePlatformView {
  var color = "#3b82f6"
  var side = 64.0

  /// The view's backing layer (AppKit makes one on request).
  private var fill: CALayer? {
    #if canImport(UIKit)
    layer
    #else
    layer
    #endif
  }

  override init(frame: CGRect) {
    super.init(frame: frame)
    #if !canImport(UIKit)
    wantsLayer = true
    #endif
    fill?.cornerRadius = 8
  }

  required init?(coder: NSCoder) { fatalError("init(coder:) is not supported") }

  /// `#rgb` / `#rrggbb` as a CGColor (black for anything else).
  func paint(inverted: Bool = false) {
    var hex = color.hasPrefix("#") ? String(color.dropFirst()) : color
    if hex.count == 3 { hex = hex.map { "\($0)\($0)" }.joined() }
    let v = UInt32(hex.count == 6 ? hex : "000000", radix: 16) ?? 0
    var c = [CGFloat(v >> 16 & 0xff), CGFloat(v >> 8 & 0xff), CGFloat(v & 0xff)].map { $0 / 255 }
    if inverted { c = c.map { 1 - $0 } }
    fill?.backgroundColor = CGColor(red: c[0], green: c[1], blue: c[2], alpha: 1)
  }
}

public final class SwatchView: SwatchViewSpec<SwatchFill> {
  public override func makeView() -> SwatchFill { SwatchFill(frame: .zero) }

  public override func setColor(_ view: SwatchFill, _ value: String) { view.color = value }
  public override func setSide(_ view: SwatchFill, _ value: Double) { view.side = value }

  /// Once per batch of changed props: draw, report the natural size, tell JS what was drawn.
  public override func propsUpdated(_ view: SwatchFill) {
    view.paint()
    reportSize(view, width: view.side, height: view.side)
    emitPaint(view, Painted(color: view.color, side: view.side))
  }

  public override func flash(_ view: SwatchFill, promise: BakeNativePromise<Void>) {
    view.paint(inverted: true)
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak view] in view?.paint() }
    promise.resolve()
  }
}
