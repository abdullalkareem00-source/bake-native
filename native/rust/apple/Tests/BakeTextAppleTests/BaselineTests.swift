import CoreGraphics
import CoreText
import Foundation
@_spi(Testing) @testable import BakeTextCoreText
import Testing

extension ProcessTextState {
  /// Glyphs with vertical offsets (GPOS mark positioning: combining accents, Hebrew points,
  /// Arabic dots) are drawn where a y-up context draws them. The backend draws into the host's
  /// y-down context with its user space flipped at each line's baseline (`baselineSpace`); a
  /// flipped text matrix instead drew a right-to-left run that has such offsets off its baseline
  /// (an Arabic line 3 px low at 18 px, against Chromium). Left-to-right runs were not moved.
  @Suite struct BaselineTests {
    /// The text as `bake_text_layout_draw` draws it (one line, its baseline as `draw` snaps it), and as Core Text draws the same line into a
    /// y-up context with its baseline on the same device px (2x, `render`'s bitmap).
    func drawn(_ text: String, family: String, size: Double) -> (ours: [UInt8], yUp: [UInt8], flippedTextMatrix: [UInt8]) {
      BakeTextCoreText.install()
      let s = style([family], size, lineHeight: .px(44), whiteSpace: .nowrap)
      let layout = RustText(runs: [TextRun(text: text, style: s)], block: s)
      let width = 180.0, height = 48.0
      let line = layout.lines(width)[0]
      let ours = render(width: width, height: height) { ctx, rect in layout.draw(in: ctx, rect: rect) }
      let font = CoreTextFontResolver.font(families: [family], size: size, weight: 400, italic: false)
      let ct = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: [
        NSAttributedString.Key(kCTFontAttributeName as String): font,
        NSAttributedString.Key(kCTForegroundColorAttributeName as String): CGColor(srgbRed: 0, green: 0, blue: 0, alpha: 1),
      ]))
      // `render`'s bitmap and its rect (2, 2) at 2x; the baseline as `draw` snaps it.
      let pw = Int((width * 2).rounded(.up)) + 8, ph = Int((height * 2).rounded(.up)) + 8
      let baseline = ((2 + line.baseline) * 2 + 0.5).rounded(.down) / 2
      let x = 2 + line.x
      func bitmap(_ draw: (CGContext) -> Void) -> [UInt8] {
        var bytes = [UInt8](repeating: 0, count: pw * ph * 4)
        bytes.withUnsafeMutableBytes { buf in
          let ctx = CGContext(data: buf.baseAddress, width: pw, height: ph, bitsPerComponent: 8, bytesPerRow: pw * 4,
                              space: CGColorSpace(name: CGColorSpace.sRGB)!,
                              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
          draw(ctx)
        }
        return bytes
      }
      let yUp = bitmap { ctx in
        ctx.scaleBy(x: 2, y: 2)  // y up: row 0 of the buffer is the top, as in `render`
        ctx.textPosition = CGPoint(x: x, y: Double(ph) / 2 - baseline)
        CTLineDraw(ct, ctx)
      }
      let flipped = bitmap { ctx in
        ctx.translateBy(x: 0, y: CGFloat(ph))
        ctx.scaleBy(x: 2, y: -2)
        ctx.textMatrix = CGAffineTransform(scaleX: 1, y: -1)
        ctx.textPosition = CGPoint(x: x, y: baseline)
        CTLineDraw(ct, ctx)
      }
      return (ours, yUp, flipped)
    }

    @Test func combiningMarksAreDrawnWhereAYUpContextDrawsThem() {
      // Times positions the dot below and the circumflex / acute / tilde above with GPOS offsets
      // (1.5 to 7 px at 18 px).
      let d = drawn("x\u{323}\u{302} q\u{301}\u{303}", family: "Times", size: 18)
      #expect(d.ours.contains { $0 != 0 })
      #expect(d.ours == d.yUp)
    }

    @Test func arabicMarksAndDotsAreDrawnWhereAYUpContextDrawsThem() {
      // Arial's Arabic: harakat and dots of joined letters with GPOS offsets (up to 4.3 px at 18 px).
      let d = drawn("\u{639}\u{64E}\u{631}\u{64E}\u{628}\u{650}\u{64A}\u{64E}\u{651}\u{629} \u{645}\u{631}\u{62D}\u{628}\u{627} \u{628}\u{627}\u{644}\u{639}\u{627}\u{644}\u{645}",
                    family: "Arial", size: 18)
      #expect(d.ours.contains { $0 != 0 })
      #expect(d.ours == d.yUp)
      #expect(d.flippedTextMatrix != d.yUp)
    }

    @Test func hebrewPointsAreDrawnWhereAYUpContextDrawsThem() {
      // Arial's Hebrew: points (niqqud) with GPOS offsets.
      let d = drawn("\u{5E9}\u{5B8}\u{5C1}\u{5DC}\u{5D5}\u{5B9}\u{5DD} \u{5D1}\u{5BC}\u{5B0}\u{5E8}\u{5B5}\u{5D0}\u{5E9}\u{5C1}\u{5B4}\u{5D9}\u{5EA}",
                    family: "Arial", size: 18)
      #expect(d.ours.contains { $0 != 0 })
      #expect(d.ours == d.yUp)
      #expect(d.flippedTextMatrix != d.yUp)
    }

    @Test func textWithoutVerticalOffsetsIsUnchanged() {
      let d = drawn("Sphinx of black quartz", family: "Times", size: 18)
      #expect(d.ours == d.yUp)
      #expect(d.flippedTextMatrix == d.yUp)
    }
  }
}
