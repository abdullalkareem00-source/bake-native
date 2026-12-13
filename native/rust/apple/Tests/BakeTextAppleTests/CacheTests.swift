import CoreText
import Foundation
@_spi(Testing) @testable import BakeTextCoreText
import Testing

extension ProcessTextState {
  /// Text block reuse on CoreText: a layout from the process-wide cache gives the same sizes,
  /// lines and pixels as one shaped for itself, whatever order widths are asked in; a colour change
  /// shares the shaped paragraph but paints the new colour.
  @Suite struct CacheTests {
    static let widths: [Double?] = [nil] + TextCases.widths.map { $0 } + [137, 240, 333.3, 12.5]

    @Test func cachedMatchesUncached() {
      var failures: [String] = []
      for c in TextCases.cases {
        let fresh = RustText(runs: c.runs, block: c.block)
        let cached = RustText(runs: c.runs, block: c.block, cached: true)
        let again = RustText(runs: c.runs, block: c.block, cached: true)
        if bake_text_layout_shares_shaping(cached.layout, again.layout) == 0 { failures.append("\(c.name): not shared") }
        if fresh.minContentWidth() != cached.minContentWidth() { failures.append("\(c.name): min-content") }
        // Widest first, then back: the second pass is served from the line cache. The reference is
        // a new layout per width, so it answers each width without any earlier result.
        for w in Self.widths.reversed() + Self.widths {
          let reference = RustText(runs: c.runs, block: c.block)
          let a = reference.lines(w), b = again.lines(w)
          let same = a.count == b.count && zip(a, b).allSatisfy {
            ($0.start, $0.end, $0.width, $0.x, $0.top, $0.baseline) == ($1.start, $1.end, $1.width, $1.x, $1.top, $1.baseline)
          }
          if !same || RustText(runs: c.runs, block: c.block).measure(w) != again.measure(w) { failures.append("\(c.name) at \(String(describing: w))") }
        }
        for width in [137.0, 240.0] {
          let h = Double(fresh.measure(width).height)
          let a = render(width: width, height: h) { fresh.draw(in: $0, rect: $1) }
          let b = render(width: width, height: h) { again.draw(in: $0, rect: $1) }
          if a != b { failures.append("\(c.name): pixels at \(width)") }
        }
      }
      failures.forEach { print("CACHE MISMATCH \($0)") }
      #expect(failures.isEmpty)
    }

    @Test func colourChangeSharesShapingAndPaintsNewColour() {
      var black = style(["system-ui"], 16, underline: false)
      black.color = .init(r: 0, g: 0, b: 0, a: 1)
      var red = black
      red.color = .init(r: 1, g: 0, b: 0, a: 1)
      red.underlineInEffect = true
      let text = "Colour change on a text that wraps over a few lines in the box"
      let a = RustText(runs: [TextRun(text: text, style: black)], block: black, cached: true)
      let b = RustText(runs: [TextRun(text: text, style: red)], block: black, cached: true)
      let reference = RustText(runs: [TextRun(text: text, style: red)], block: black)
      #expect(bake_text_layout_shares_shaping(a.layout, b.layout) == 1)
      let width = 180.0, h = Double(reference.measure(width).height)
      let want = render(width: width, height: h) { reference.draw(in: $0, rect: $1) }
      let got = render(width: width, height: h) { b.draw(in: $0, rect: $1) }
      let old = render(width: width, height: h) { a.draw(in: $0, rect: $1) }
      #expect(got == want)
      #expect(got != old)
    }
  }
}
