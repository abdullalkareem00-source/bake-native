import CoreText
import Foundation
import Testing
import BakeTextCoreText

/// A `ComputedStyle` as C, owning the family strings it points to.
final class CStyle {
  let style: BakeTextStyle
  private let families: UnsafeMutablePointer<BakeTextStr>
  private let strings: [UnsafeMutablePointer<UInt8>]

  init(_ s: ComputedStyle) {
    let fams = s.fontFamily
    families = .allocate(capacity: max(1, fams.count))
    strings = fams.map { f in
      let u = Array(f.utf8)
      let p = UnsafeMutablePointer<UInt8>.allocate(capacity: max(1, u.count))
      p.initialize(from: u, count: u.count)
      return p
    }
    for (i, f) in fams.enumerated() { families[i] = BakeTextStr(ptr: strings[i], len: f.utf8.count) }
    style = BakeTextStyle(families: families, family_count: fams.count, font_size: s.fontSize,
                         letter_spacing: s.letterSpacing, color: (s.color.r, s.color.g, s.color.b, s.color.a),
                         font_weight: Int32(s.fontWeight), italic: s.italic ? 1 : 0,
                         underline: s.underlineInEffect ? 1 : 0, line_through: s.lineThroughInEffect ? 1 : 0,
                         ellipsis: 0,
                         no_synthesis: (s.synthesis.weight ? 0 : UInt8(BAKE_TEXT_NO_WEIGHT_SYNTHESIS))
                           | (s.synthesis.style ? 0 : UInt8(BAKE_TEXT_NO_STYLE_SYNTHESIS)))
  }

  deinit {
    strings.forEach { $0.deallocate() }
    families.deallocate()
  }
}

func cBlock(_ s: ComputedStyle, _ style: CStyle) -> BakeTextBlock {
  let (kind, value): (UInt8, Double) = switch s.lineHeight {
  case .normal: (UInt8(BAKE_TEXT_LINE_HEIGHT_NORMAL), 0)
  case .px(let v): (UInt8(BAKE_TEXT_LINE_HEIGHT_PX), v)
  case .factor(let f): (UInt8(BAKE_TEXT_LINE_HEIGHT_FACTOR), f)
  }
  let ws: UInt8 = switch s.whiteSpace {
  case .normal: 0
  case .nowrap: 1
  case .pre: 2
  case .preWrap: 3
  case .preLine: 4
  case .breakSpaces: 5
  }
  let align: UInt8 = switch s.textAlign {
  case .start: 0
  case .left: 1
  case .center: 2
  case .right: 3
  case .end: 4
  case .justify: 5
  }
  return BakeTextBlock(style: style.style, line_height: value, line_height_kind: kind, white_space: ws, text_align: align, word_break: s.wordBreak, overflow_wrap: s.overflowWrap, direction: s.rtl ? 1 : 0)
}

/// The Rust layout (bake-text over the CoreText callbacks) of styled runs in a block.
final class RustText {
  let layout: OpaquePointer

  /// `cached`: through the process-wide text cache (`bake_text_layout_new_cached`).
  init(runs: [TextRun], block: ComputedStyle, cached: Bool = false) {
    BakeTextCoreText.install()
    var text: [UInt16] = []
    let styles = runs.map { CStyle($0.style) }
    var cruns: [BakeTextRun] = []
    for (run, s) in zip(runs, styles) {
      let start = text.count
      text.append(contentsOf: run.text.utf16)
      var st = s.style
      st.ellipsis = run.ellipsis ? 1 : 0
      cruns.append(BakeTextRun(start: start, length: text.count - start, style: st))
    }
    let bs = CStyle(block)
    var b = cBlock(block, bs)
    layout = withExtendedLifetime((styles, bs)) {
      cached ? bake_text_layout_new_cached(text, text.count, cruns, cruns.count, &b)!
        : bake_text_layout_new(text, text.count, cruns, cruns.count, &b)!
    }
  }

  deinit { bake_text_layout_free(layout) }

  func measure(_ maxWidth: Double?) -> CGSize {
    var w = 0.0, h = 0.0
    bake_text_layout_measure(layout, maxWidth ?? .infinity, &w, &h)
    return CGSize(width: w, height: h)
  }

  func minContentWidth() -> Double { bake_text_layout_min_content_width(layout) }

  func lines(_ maxWidth: Double?) -> [BakeTextLine] {
    let n = bake_text_layout_lines(layout, maxWidth ?? .infinity, nil, 0)
    var out = [BakeTextLine](repeating: BakeTextLine(), count: n)
    _ = bake_text_layout_lines(layout, maxWidth ?? .infinity, &out, n)
    return out
  }

  func starts(_ maxWidth: Double?) -> [Int] { lines(maxWidth).map(\.start) }

  func draw(in ctx: CGContext, rect: CGRect) {
    bake_text_layout_draw(layout, rect.minX, rect.minY, rect.width, rect.height, Unmanaged.passUnretained(ctx).toOpaque())
  }
}

func style(_ families: [String] = ["system-ui"], _ size: Double = 16, weight: Int = 400, italic: Bool = false,
           letterSpacing: Double = 0, underline: Bool = false, lineHeight: CSSLineHeight = .normal,
           whiteSpace: CSSWhiteSpace = .normal, align: CSSTextAlign = .start) -> ComputedStyle {
  var s = ComputedStyle()
  s.fontFamily = families
  s.fontSize = size
  s.fontWeight = weight
  s.italic = italic
  s.letterSpacing = letterSpacing
  s.underlineInEffect = underline
  s.lineHeight = lineHeight
  s.whiteSpace = whiteSpace
  s.textAlign = align
  return s
}

/// An RGBA8 bitmap of `draw` at 2x into a `width` x `height` box (y down).
func render(width: Double, height: Double, _ draw: (CGContext, CGRect) -> Void) -> [UInt8] {
  let scale = 2.0
  let pw = Int((width * scale).rounded(.up)) + 8, ph = Int((height * scale).rounded(.up)) + 8
  var bytes = [UInt8](repeating: 0, count: pw * ph * 4)
  bytes.withUnsafeMutableBytes { buf in
    let ctx = CGContext(data: buf.baseAddress, width: pw, height: ph, bitsPerComponent: 8, bytesPerRow: pw * 4,
                        space: CGColorSpace(name: CGColorSpace.sRGB)!,
                        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.translateBy(x: 0, y: CGFloat(ph))
    ctx.scaleBy(x: scale, y: -scale)  // y down, in px
    draw(ctx, CGRect(x: 2, y: 2, width: width, height: height))
  }
  return bytes
}

/// The process's `@font-face` faces and the text cache they clear when they change are shared by
/// every test in the process, and Swift Testing runs suites in parallel. The suites that change
/// the faces (FontFaceCorpusTests) and the one that checks what the cache shares (CacheTests) are
/// nested here, so they run one at a time: a face registered while CacheTests built its second
/// layout cleared the cache under it ("not shared"), a failure of the test, not of the cache.
@Suite(.serialized) enum ProcessTextState {}
