import CoreText
import Foundation
@_spi(Testing) @testable import BakeTextCoreText
import Testing

/// The Swift core's text layout tests (native/core-tests/TextLayoutTests.swift, removed with it),
/// run through the Rust layout on CoreText.
@Suite struct TextLayoutPortTests {
  func block(_ text: String, size: Double = 13.12, whiteSpace: CSSWhiteSpace = .normal) -> RustText {
    let s = style(["system-ui"], size, whiteSpace: whiteSpace)
    return RustText(runs: [TextRun(text: text, style: s)], block: s)
  }

  /// UAX #14 forbids a break between "the " and ".tsrx" (LB13); WebKit breaks after any space.
  @Test func breaksAfterSpaceBeforePunctuation() {
    let b = block("Scaffold an app, mount a component, and the .tsrx essentials.")
    #expect(b.starts(308) == [0, 44])
    #expect(block("x ( y ) z").starts(1) == [0, 2, 4, 6, 8])
  }

  /// A word wider than the box overflows on its own line instead of being split.
  @Test func longWordOverflows() {
    let b = block("Supercalifragilisticexpialidocious word")
    let ls = b.lines(50)
    #expect(ls.map(\.start) == [0, 35])
    #expect(ls[0].width > 50)
    // min-content is the widest unbreakable piece, not the widest glyph.
    #expect(b.minContentWidth() == (ls[0].width * 64).rounded(.up) / 64)
  }

  @Test func whiteSpaceModes() {
    #expect(block("one two three", whiteSpace: .nowrap).starts(10) == [0])
    #expect(block("ab\ncd", whiteSpace: .preWrap).starts(1000) == [0, 3])
    #expect(block("ab\ncd ef", whiteSpace: .preLine).starts(1) == [0, 3, 6])
    #expect(block("one two").starts(nil) == [0])
  }

  /// Blink's macOS-only extra ascent for Times, Helvetica and Courier (BakeTextCoreText.metrics).
  func macAscentHack(_ font: CTFont) -> Double {
    #if os(macOS)
    guard ["Times", "Helvetica", "Courier"].contains(CTFontCopyFamilyName(font) as String) else { return 0 }
    let sum = Float(Double(CTFontGetAscent(font)).rounded() + Double(CTFontGetDescent(font)).rounded())
    return Double((sum * 0.15 + 0.5).rounded(.down))
    #else
    return 0
    #endif
  }

  /// `TextSystem.lineHeight` / `.width` (the android-host seam) through the C ABI.
  @Test func lineHeightAndWidth() {
    BakeTextCoreText.install()
    for s in [style(["system-ui"], 13.12), style(["serif"], 16), style(["monospace"], 12, lineHeight: .factor(1.5)),
              style(["Helvetica"], 20, lineHeight: .px(31))] {
      let cs = CStyle(s)
      var b = cBlock(s, cs)
      let font = CoreTextFontResolver.font(families: s.fontFamily, size: s.fontSize, weight: s.fontWeight, italic: s.italic)
      // CSS line-height: px as given, a factor of the font size, `normal` = ascent + descent +
      // leading, each rounded (Chromium on macOS; the frozen Swift TextBlock did the same).
      let want: Double = switch s.lineHeight {
      case .px(let v): v
      case .factor(let f): f * s.fontSize
      case .normal:
        Double(CTFontGetAscent(font)).rounded() + Double(CTFontGetDescent(font)).rounded() + Double(CTFontGetLeading(font)).rounded()
          + macAscentHack(font)
      }
      #expect(bake_text_line_height(&b) == want)
      for text in ["Label", "Sign in", "한국어 버튼", "a b  "] {
        let u = Array(text.utf16)
        let a = NSAttributedString(string: text, attributes: [
          NSAttributedString.Key(kCTFontAttributeName as String): font])
        let ref = Double(CTLineGetTypographicBounds(CTLineCreateWithAttributedString(a), nil, nil, nil))
        let got = withExtendedLifetime(cs) { bake_text_width(u, u.count, [cs.style]) }
        #expect(got == ref, "\(text): \(got) vs \(ref)")
      }
    }
  }
}
