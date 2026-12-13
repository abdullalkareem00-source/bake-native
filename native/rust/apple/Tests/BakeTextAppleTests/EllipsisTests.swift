import CoreText
import Foundation
@_spi(Testing) @testable import BakeTextCoreText
import Testing

/// The ellipsis the core inserts (`text-overflow: ellipsis`, `-webkit-line-clamp`) is shaped as
/// Blink shapes it, on its own (script Common, the font's DFLT glyph), not as Core Text shapes a
/// "…" after Latin text. The parity face (Noto Sans KR) shows the difference: its Latin `locl`
/// swaps U+2026 for a baseline "…" (glyph 496, 15.886 px at 15 px); DFLT keeps the cmap's
/// centred "⋯" (glyph 205, 15 px), which Chromium draws.
@Suite(.serialized) struct EllipsisTests {
  static let family = "Bake Parity Sans"
  static let registered: Bool = {
    let font = URL(fileURLWithPath: #filePath)
      .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
      .appendingPathComponent("../../../tests/e2e/parity5/fonts/BakeParitySans-Regular.ttf").standardizedFileURL
    return CTFontManagerRegisterFontsForURL(font as CFURL, .process, nil)
      || (CTFontCopyFamilyName(CoreTextFontResolver.font(families: [family], size: 15, weight: 400, italic: false)) as String) == family
  }()

  func runs(_ text: String, ellipsis: Bool) -> [TextRun] {
    let s = style([Self.family], 15, whiteSpace: .nowrap)
    return [TextRun(text: text, style: s), TextRun(text: "\u{2026}", style: s, ellipsis: ellipsis)]
  }

  func layout(_ text: String, ellipsis: Bool) -> RustText {
    RustText(runs: runs(text, ellipsis: ellipsis), block: style([Self.family], 15, whiteSpace: .nowrap))
  }

  @Test func theInsertedEllipsisTakesTheGlyphAdvanceOfItsFont() throws {
    try #require(Self.registered)
    // Alone: the cmap glyph's 15 px (Core Text's Latin form is 15.886).
    #expect(layout("", ellipsis: true).measure(nil).width == 15)
    // After text: 0.886 px narrower than a "…" of the content (widths in 1/64 px).
    let marked = layout("for ", ellipsis: true).measure(nil).width
    let content = layout("for ", ellipsis: false).measure(nil).width
    #expect(abs(content - marked - 0.88623046875) <= 1.0 / 64)
  }

  @Test func theInsertedEllipsisDrawsTheCmapGlyphAfterTheText() throws {
    try #require(Self.registered)
    let marked = layout("for ", ellipsis: true)
    let line = try #require(marked.lines(nil).first)
    let drawn = render(width: 80, height: 24) { ctx, rect in marked.draw(in: ctx, rect: rect) }
    // The same text without the ellipsis, then glyph 205 drawn by hand where the text ends.
    let s = style([Self.family], 15, whiteSpace: .nowrap)
    let words = RustText(runs: [TextRun(text: "for ", style: s)], block: s)
    let font = CoreTextFontResolver.font(families: [Self.family], size: 15, weight: 400, italic: false)
    var c: UniChar = 0x2026
    var glyph: CGGlyph = 0
    try #require(CTFontGetGlyphsForCharacters(font, &c, &glyph, 1))
    #expect(glyph == 205)
    let expected = render(width: 80, height: 24) { ctx, rect in
      words.draw(in: ctx, rect: rect)
      ctx.saveGState()
      ctx.setFillColor(CGColor(srgbRed: 0, green: 0, blue: 0, alpha: 1))
      // The baseline as `draw` snaps it (2x: half device px, rounded half up).
      let baseline = ((rect.minY + line.baseline) * 2 + 0.5).rounded(.down) / 2
      // Where Core Text ends "for " (unrounded, as the run delegate's run starts there).
      let text = CFAttributedStringCreate(nil, "for " as CFString, [kCTFontAttributeName: font] as CFDictionary)!
      let wordsWidth = CTLineGetTypographicBounds(CTLineCreateWithAttributedString(text), nil, nil, nil)
      BakeTextCoreText.baselineSpace(ctx, CGPoint(x: rect.minX + line.x + wordsWidth, y: baseline))
      CTFontDrawGlyphs(font, [glyph], [.zero], 1, ctx)
      ctx.restoreGState()
    }
    #expect(drawn == expected)
    // Unmarked, Core Text's Latin glyph: other pixels.
    let content = layout("for ", ellipsis: false)
    #expect(render(width: 80, height: 24) { ctx, rect in content.draw(in: ctx, rect: rect) } != expected)
  }
}
