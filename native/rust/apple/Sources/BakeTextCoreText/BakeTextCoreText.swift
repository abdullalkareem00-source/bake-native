@_exported import CBakeText
import CoreGraphics
import CoreText
import Foundation
import os
#if canImport(AppKit)
import AppKit
#elseif canImport(UIKit)
import UIKit
#endif

/// CoreText as the bake-text backend: the Rust core breaks lines and builds line boxes; CoreText
/// resolves fonts, shapes paragraphs (advances per UTF-16 unit), measures tab-free ranges,
/// finds the Unicode line break opportunities and draws. Rust positions the ranges around tabs.
package enum BakeTextCoreText {
  /// Installs the CoreText callbacks (idempotent). Call once at startup, before any layout.
  package static func install() { _ = installed }

  private static let installed: Void = {
    var cb = BakeTextCallbacks(
      context: nil,
      font_metrics: { _, style, out in out.pointee = BakeTextCoreText.metrics(TextStyle(style.pointee)) },
      shape: { _, text, length, runs, count, advances, rtl in BakeTextCoreText.shape(text, length, runs, count, advances, rtl: rtl != 0) },
      line_width: { _, paragraph, start, end, typographic, trailing in
        guard let paragraph else { return }
        let p = Unmanaged<Paragraph>.fromOpaque(paragraph).takeUnretainedValue()
        let line = CTTypesetterCreateLine(p.typesetter, CFRange(location: start, length: end - start))
        typographic.pointee = CTLineGetTypographicBounds(line, nil, nil, nil)
        trailing.pointee = CTLineGetTrailingWhitespaceWidth(line)
      },
      line_breaks: { _, text, length, out, capacity in BakeTextCoreText.lineBreaks(text, length, out, capacity) },
      draw: { _, paragraph, lines, count, x, y, target in
        guard let paragraph, let target else { return }
        BakeTextCoreText.draw(paragraph, lines, count, x, y, target)
      },
      release: { _, paragraph in
        if let paragraph { Unmanaged<Paragraph>.fromOpaque(paragraph).release() }
      })
    bake_text_install_callbacks(&cb)
  }()

  /// Loads CoreText's shaping, line breaking and the system font once, on a background thread
  /// (idempotent): the first screen measures its text on main right after a root is created,
  /// and CoreText's first use (font tables, typesetter setup) would otherwise be paid there.
  package static func prewarm() { _ = prewarmed }

  private static let prewarmed: Void = {
    DispatchQueue.global(qos: .userInitiated).async {
      var text = Array("BakeNative 0123 warm-up".utf16)
      for weight in [400, 600, 700] {
        let font = CoreTextFontResolver.font(families: ["system-ui"], size: 16, weight: weight, italic: false)
        let attrs = [kCTFontAttributeName: font] as CFDictionary
        let string = CFAttributedStringCreate(nil, String(decoding: text, as: UTF16.self) as CFString, attrs)!
        let typesetter = CTTypesetterCreateWithAttributedString(string)
        let line = CTTypesetterCreateLine(typesetter, CFRange(location: 0, length: text.count))
        _ = CTLineGetTypographicBounds(line, nil, nil, nil)
        _ = CTFontGetAscent(font)
      }
      var breaks = [Int](repeating: 0, count: 8)
      _ = text.withUnsafeMutableBufferPointer { t in
        breaks.withUnsafeMutableBufferPointer { b in lineBreaks(t.baseAddress, t.count, b.baseAddress!, b.count) }
      }
    }
  }()

  /// A run style read from C.
  struct TextStyle {
    var families: [String]
    var size: Double, weight: Int, italic: Bool
    var letterSpacing: Double
    var color: (Double, Double, Double, Double)
    var underline: Bool
    /// The ellipsis the core inserted (`BakeTextStyle.ellipsis`): see `shapeEllipsis`.
    var ellipsis: Bool
    /// CSS `font-synthesis` (`BakeTextStyle.no_synthesis`): whether an `@font-face` face that
    /// lacks the weight / style may be drawn with a synthetic bold / oblique.
    var synthesis: (weight: Bool, style: Bool)

    init(_ s: BakeTextStyle) {
      families = (0..<s.family_count).map { i in
        let f = s.families[i]
        return String(decoding: UnsafeBufferPointer(start: f.ptr, count: f.len), as: UTF8.self)
      }
      size = s.font_size
      weight = Int(s.font_weight)
      italic = s.italic != 0
      letterSpacing = s.letter_spacing
      color = (s.color.0, s.color.1, s.color.2, s.color.3)
      underline = s.underline != 0
      ellipsis = s.ellipsis != 0
      synthesis = (s.no_synthesis & UInt8(BAKE_TEXT_NO_WEIGHT_SYNTHESIS) == 0, s.no_synthesis & UInt8(BAKE_TEXT_NO_STYLE_SYNTHESIS) == 0)
    }

    var font: CTFont { CoreTextFontResolver.font(families: families, size: size, weight: weight, italic: italic) }
    /// The `@font-face` chain, nil when no family of the list is an app face.
    var chain: CoreTextFontResolver.Chain? {
      CoreTextFontResolver.chain(families: families, size: size, weight: weight, italic: italic, synthesis: synthesis)
    }
  }

  /// The paragraph kept for drawing.
  final class Paragraph {
    let typesetter: CTTypesetter
    /// Whether some run is drawn with a synthetic oblique (`obliqueKey`): drawn run by run.
    let oblique: Bool
    /// The inserted ellipsis's characters (UTF-16 index) and the glyph each is drawn with
    /// (`shapeEllipsis`); not empty: drawn run by run.
    let ellipsis: [Int: CGGlyph]
    /// Whether some run may be underlined (`underlineKey`): false only when none is, and
    /// `draw` then does not look through the lines' runs for one.
    let underlined: Bool
    init(_ typesetter: CTTypesetter, oblique: Bool = false, ellipsis: [Int: CGGlyph] = [:], underlined: Bool = true) {
      self.typesetter = typesetter
      self.oblique = oblique
      self.ellipsis = ellipsis
      self.underlined = underlined
    }
  }

  /// Marks a run drawn with Chromium's synthetic oblique (a 1/4 skew applied when drawing, so the
  /// advances stay the upright face's, as in Skia).
  nonisolated(unsafe) static let obliqueKey = "BakeSyntheticOblique" as CFString
  /// A run with `text-decoration: underline`; the value is its font size (CSS px).
  nonisolated(unsafe) static let underlineKey = "BakeUnderline" as CFString
  /// A character of the inserted ellipsis drawn with its font's own glyph (`shapeEllipsis`).
  nonisolated(unsafe) static let ellipsisKey = "BakeEllipsis" as CFString

  static func metrics(_ s: TextStyle) -> BakeTextFontMetrics {
    let font = s.font
    // Chromium rounds ascent and descent to whole pixels (SimpleFontData::PlatformInit): the line
    // box and the baseline use the rounded values.
    var ascent = Double(CTFontGetAscent(font)).rounded()
    let descent = Double(CTFontGetDescent(font)).rounded()
    #if os(macOS)
    // Blink's macOS-only ascent hack (FontMetrics::AscentDescentWithHacks, kept to match Safari):
    // Times, Helvetica and Courier get floor((ascent + descent) * 0.15 + 0.5) more ascent, so
    // their line box and baseline sit lower (bake-document/tests/xheight/apple). In float, as Blink:
    // in double, (ascent + descent) * 0.15 + 0.5 lands just under the integer at sums like 10.
    switch CTFontCopyFamilyName(font) as String {
    case "Times", "Helvetica", "Courier": ascent += Double((Float(ascent + descent) * 0.15 + 0.5).rounded(.down))
    default: break
    }
    #endif
    let leading = Double(CTFontGetLeading(font))
    // Chromium rounds each metric (SimpleFontData: round(ascent) + round(descent) + round(lineGap))
    // on every platform. Chrome is the reference: iOS no longer follows WebKit
    // iOS, which ceils them (and made line-height: normal up to 2 px taller).
    let normal = ascent + descent + leading.rounded()
    var space: UniChar = 0x20
    var glyph: CGGlyph = 0
    var advance = CGSize.zero
    if CTFontGetGlyphsForCharacters(font, &space, &glyph, 1) {
      CTFontGetAdvancesForGlyphs(font, .horizontal, &glyph, &advance, 1)
    }
    return BakeTextFontMetrics(ascent: ascent, descent: descent, leading: leading, normal_line_height: normal,
                              space_advance: Double(advance.width), x_height: xHeight(font))
  }

  /// Keyed by the font object, which is kept: a font freed and another made at its address would
  /// otherwise get its x-height.
  nonisolated(unsafe) private static var xHeights: [ObjectIdentifier: (font: CTFont, value: Double)] = [:]
  private static let xHeightLock = NSLock()

  /// Blink's FontMetrics::XHeight on Apple platforms (SimpleFontData::PlatformInit over Skia's
  /// CoreText scaler; bake-text/X-HEIGHT.md), in px, unrounded; negative when the font has none
  /// (Rust then uses Blink's fallback, the rounded ascent * 0.56). Checked against Chromium on
  /// macOS (bake-document/tests/xheight/apple).
  /// - Skia's fXHeight: OS/2 sxHeight scaled to the size when the table is version 2 or later
  ///   and the value is not 0, otherwise CTFontGetXHeight.
  /// - When it is not 0 and the font maps `x`, Blink replaces it with the top of the `x` glyph:
  ///   the bounds of its path (Skia's SkPath::getBounds, control points included, not rounded),
  ///   or of the glyph when it has no path (a bitmap glyph).
  /// Cached per font (the resolver returns one CTFont per family, size, weight and style).
  static func xHeight(_ font: CTFont) -> Double {
    let key = ObjectIdentifier(font)
    xHeightLock.lock()
    if let v = xHeights[key] { xHeightLock.unlock(); return v.value }
    xHeightLock.unlock()
    let v = computeXHeight(font)
    xHeightLock.lock()
    xHeights[key] = (font, v)
    xHeightLock.unlock()
    return v
  }

  /// Drops the cached x-heights (and the fonts they keep): the faces changed (`refreshFaces`).
  static func forgetXHeights() {
    xHeightLock.lock()
    xHeights.removeAll()
    xHeightLock.unlock()
  }

  private static func computeXHeight(_ font: CTFont) -> Double {
    var skia = Double(CTFontGetXHeight(font))
    if let os2 = CTFontCopyTable(font, CTFontTableTag(kCTFontTableOS2), []) as Data?, os2.count >= 88 {
      let byte = { (i: Int) in UInt16(os2[os2.startIndex + i]) }
      let version = byte(0) << 8 | byte(1)
      let sxHeight = Int16(bitPattern: byte(86) << 8 | byte(87))
      if version >= 2 && sxHeight != 0 {
        skia = Double(sxHeight) * Double(CTFontGetSize(font)) / Double(CTFontGetUnitsPerEm(font))
      }
    }
    guard skia != 0 else { return -1 }
    var x: UniChar = 0x78
    var glyph: CGGlyph = 0
    guard CTFontGetGlyphsForCharacters(font, &x, &glyph, 1), glyph != 0 else { return skia }
    if let path = CTFontCreatePathForGlyph(font, glyph, nil), !path.isEmpty {
      return Double(path.boundingBox.maxY)
    }
    return Double(CTFontGetBoundingRectsForGlyphs(font, .horizontal, &glyph, nil, 1).maxY)
  }

  static func attributes(_ s: TextStyle) -> [CFString: Any] {
    var a: [CFString: Any] = [
      kCTFontAttributeName: s.font,
      kCTForegroundColorAttributeName: CGColor(srgbRed: s.color.0, green: s.color.1, blue: s.color.2, alpha: s.color.3),
    ]
    // The inserted ellipsis has no letter-spacing (Blink shapes it alone, without it).
    if s.letterSpacing != 0 && !s.ellipsis { a[kCTKernAttributeName] = s.letterSpacing }
    // Underlines are drawn after the glyphs as Chromium draws them (`drawUnderlines`), not by
    // Core Text, whose thickness and position differ.
    if s.underline { a[underlineKey] = s.size }
    return a
  }

  static func shape(_ text: UnsafePointer<UInt16>?, _ length: Int, _ runs: UnsafePointer<BakeTextRun>?, _ count: Int,
                    _ advances: UnsafeMutablePointer<Double>, rtl: Bool = false) -> UnsafeMutableRawPointer? {
    let string = CFStringCreateWithCharacters(nil, text, length)!
    let a = CFAttributedStringCreateMutable(nil, 0)!
    CFAttributedStringReplaceString(a, CFRange(location: 0, length: 0), string)
    CFAttributedStringBeginEditing(a)
    var oblique = false
    var underlined = false
    var ellipsis: [Int: CGGlyph] = [:]
    for i in 0..<count {
      let r = runs![i]
      let style = TextStyle(r.style)
      underlined = underlined || style.underline
      CFAttributedStringSetAttributes(a, CFRange(location: r.start, length: r.length),
                                      attributes(style) as CFDictionary, true)
      if let text, let chain = style.chain { oblique = applyFaces(chain, style, a, text, r.start, r.length) || oblique }
      if style.ellipsis, let text { shapeEllipsis(a, text, r.start, r.length, into: &ellipsis) }
    }
    if rtl, length > 0 {
      // The paragraph's base direction (CSS `direction: rtl`): Core Text's bidi resolves and
      // reorders each line with it, and a line's trailing white space goes to its left.
      var direction = CTWritingDirection.rightToLeft
      let style = withUnsafeBytes(of: &direction) { d in
        var setting = CTParagraphStyleSetting(spec: .baseWritingDirection, valueSize: d.count, value: d.baseAddress!)
        return CTParagraphStyleCreate(&setting, 1)
      }
      CFAttributedStringSetAttribute(a, CFRange(location: 0, length: length), kCTParagraphStyleAttributeName, style)
    }
    CFAttributedStringEndEditing(a)
    let typesetter = CTTypesetterCreateWithAttributedString(a)
    advances.initialize(repeating: 0, count: length)
    func shapeSegment(_ start: Int, _ end: Int) {
      guard start < end else { return }
      let line = CTTypesetterCreateLine(typesetter, CFRange(location: start, length: end - start))
      for run in CTLineGetGlyphRuns(line) as! [CTRun] {
        let n = CTRunGetGlyphCount(run)
        var adv = [CGSize](repeating: .zero, count: n)
        var idx = [CFIndex](repeating: 0, count: n)
        CTRunGetAdvances(run, CFRange(location: 0, length: n), &adv)
        CTRunGetStringIndices(run, CFRange(location: 0, length: n), &idx)
        for g in 0..<n where idx[g] >= 0 && idx[g] < length { advances[idx[g]] += Double(adv[g].width) }
      }
    }
    if let text {
      var start = 0
      for tab in 0..<length where text[tab] == 0x09 {
        shapeSegment(start, tab)
        start = tab + 1
      }
      shapeSegment(start, length)
    }
    return Unmanaged.passRetained(Paragraph(typesetter, oblique: oblique, ellipsis: ellipsis, underlined: underlined)).toOpaque()
  }

  /// The ellipsis the core inserted, shaped as Blink shapes it (`LineTruncator::SetupEllipsis`):
  /// on its own, so its script is Common and HarfBuzz uses the font's DFLT script, whose glyph
  /// for U+2026 is the cmap's. Core Text gives it the script of the text around it, or Latin
  /// alone, and applies that script's `locl`, which no attribute turns off: a CJK face then draws
  /// its baseline "…" (Noto Sans KR: glyph 496, 16 px wide at 15 px) where Chromium draws the
  /// centred "⋯" (glyph 205, 15 px). So each of its characters keeps the font Core Text chose
  /// for it (`applyFaces`) but takes the cmap glyph: a run delegate gives Core Text that glyph's
  /// advance (line widths, offsets) and `draw` draws the glyph itself. A character the font has
  /// no glyph for is left to Core Text (its fallback font).
  static func shapeEllipsis(_ a: CFMutableAttributedString, _ text: UnsafePointer<UInt16>, _ start: Int, _ length: Int,
                            into glyphs: inout [Int: CGGlyph]) {
    for i in start..<(start + length) where !UTF16.isLeadSurrogate(text[i]) && !UTF16.isTrailSurrogate(text[i]) {
      guard let value = CFAttributedStringGetAttribute(a, i, kCTFontAttributeName, nil) else { continue }
      let font = value as! CTFont
      var c = text[i]
      var glyph: CGGlyph = 0
      guard CTFontGetGlyphsForCharacters(font, &c, &glyph, 1), glyph != 0 else { continue }
      var advance = CGSize.zero
      CTFontGetAdvancesForGlyphs(font, .horizontal, &glyph, &advance, 1)
      let metrics = EllipsisMetrics(width: advance.width, ascent: CTFontGetAscent(font), descent: CTFontGetDescent(font))
      var callbacks = CTRunDelegateCallbacks(
        version: kCTRunDelegateVersion1,
        dealloc: { Unmanaged<EllipsisMetrics>.fromOpaque($0).release() },
        getAscent: { Unmanaged<EllipsisMetrics>.fromOpaque($0).takeUnretainedValue().ascent },
        getDescent: { Unmanaged<EllipsisMetrics>.fromOpaque($0).takeUnretainedValue().descent },
        getWidth: { Unmanaged<EllipsisMetrics>.fromOpaque($0).takeUnretainedValue().width })
      guard let delegate = CTRunDelegateCreate(&callbacks, Unmanaged.passRetained(metrics).toOpaque()) else { continue }
      let range = CFRange(location: i, length: 1)
      CFAttributedStringSetAttribute(a, range, kCTRunDelegateAttributeName, delegate)
      CFAttributedStringSetAttribute(a, range, ellipsisKey, kCFBooleanTrue)
      glyphs[i] = glyph
    }
  }

  /// A run delegate's metrics (`shapeEllipsis`).
  final class EllipsisMetrics {
    let width, ascent, descent: CGFloat
    init(width: CGFloat, ascent: CGFloat, descent: CGFloat) {
      self.width = width
      self.ascent = ascent
      self.descent = descent
    }
  }

  /// Draws a run of the inserted ellipsis with the glyphs `shapeEllipsis` chose, where Core Text
  /// placed the run (the context's user space at the line's origin, y up: `baselineSpace`), in
  /// the run's colour and synthetic bold.
  static func drawEllipsis(_ run: CTRun, _ glyphs: [Int: CGGlyph], _ ctx: CGContext) {
    let attrs = CTRunGetAttributes(run) as NSDictionary
    guard let value = attrs[kCTFontAttributeName as String] else { return }
    let font = value as! CTFont
    let n = CTRunGetGlyphCount(run)
    var index = [CFIndex](repeating: 0, count: n)
    var positions = [CGPoint](repeating: .zero, count: n)
    CTRunGetStringIndices(run, CFRange(location: 0, length: n), &index)
    CTRunGetPositions(run, CFRange(location: 0, length: n), &positions)
    var gs: [CGGlyph] = [], ps: [CGPoint] = []
    for k in 0..<n { if let g = glyphs[index[k]] { gs.append(g); ps.append(positions[k]) } }
    guard !gs.isEmpty else { return }
    ctx.saveGState()
    defer { ctx.restoreGState() }
    let color = attrs[kCTForegroundColorAttributeName as String].map { $0 as! CGColor } ?? CGColor(gray: 0, alpha: 1)
    ctx.setFillColor(color)
    if let percent = (attrs[kCTStrokeWidthAttributeName as String] as? NSNumber)?.doubleValue, percent < 0 {
      // Synthetic bold as Core Text draws it (`stroke`): fill and stroke, the width a percentage
      // of the font size.
      ctx.setStrokeColor(attrs[kCTStrokeColorAttributeName as String].map { $0 as! CGColor } ?? color)
      ctx.setLineWidth(-percent / 100 * Double(CTFontGetSize(font)))
      ctx.setTextDrawingMode(.fillStroke)
    }
    CTFontDrawGlyphs(font, gs, ps, gs.count, ctx)
  }

  /// `@font-face` (the core's match, `CoreTextFontResolver.chain`): each character of a run takes
  /// the first chain entry whose `unicode-range` includes it and whose font has its glyph
  /// (combining marks and variation selectors stay with the character before); the rest keeps
  /// the first available font, behind which CoreText falls back as for any font. Synthetic bold
  /// (Chromium's, paint only) strokes the glyph outlines; synthetic oblique marks the run for
  /// `draw`. Returns whether some character is drawn oblique.
  @discardableResult
  static func applyFaces(_ chain: CoreTextFontResolver.Chain, _ style: TextStyle, _ a: CFMutableAttributedString,
                         _ text: UnsafePointer<UInt16>, _ start: Int, _ length: Int) -> Bool {
    var oblique = false
    func synthesize(_ entry: CoreTextFontResolver.Chain.Entry, _ range: CFRange) {
      if let bold = entry.strokePercent { stroke(a, range, bold, style) }
      if entry.oblique {
        CFAttributedStringSetAttribute(a, range, obliqueKey, kCFBooleanTrue)
        oblique = true
      }
    }
    guard chain.segmented else {
      synthesize(chain.entries[chain.primary], CFRange(location: start, length: length))
      return oblique
    }
    var i = start
    let end = start + length
    var runStart = start, runEntry = -1
    func flush(_ upTo: Int) {
      guard upTo > runStart else { return }
      let entry = runEntry < 0 ? chain.primary : runEntry
      let range = CFRange(location: runStart, length: upTo - runStart)
      if entry != chain.primary { CFAttributedStringSetAttribute(a, range, kCTFontAttributeName, chain.entries[entry].font) }
      synthesize(chain.entries[entry], range)
    }
    while i < end {
      var units = [text[i]]
      var c = UInt32(text[i])
      if UTF16.isLeadSurrogate(text[i]), i + 1 < end, UTF16.isTrailSurrogate(text[i + 1]) {
        units.append(text[i + 1])
        c = 0x10000 + ((c - 0xD800) << 10) + (UInt32(text[i + 1]) - 0xDC00)
      }
      let entry: Int
      if i > start && follows(c) {
        entry = runEntry
      } else {
        entry = chain.entries.firstIndex { e in
          guard e.covers(c) else { return false }
          var glyphs = [CGGlyph](repeating: 0, count: units.count)
          return CTFontGetGlyphsForCharacters(e.font, units, &glyphs, units.count)
        } ?? -1
      }
      if entry != runEntry { flush(i); runStart = i; runEntry = entry }
      i += units.count
    }
    flush(end)
    return oblique
  }

  private static func stroke(_ a: CFMutableAttributedString, _ range: CFRange, _ percent: Double, _ style: TextStyle) {
    // Negative: fill and stroke (the outline grows by half the width on each side, like Skia's
    // fake bold); the width is a percentage of the font size.
    CFAttributedStringSetAttribute(a, range, kCTStrokeWidthAttributeName, -percent as CFNumber)
    CFAttributedStringSetAttribute(a, range, kCTStrokeColorAttributeName,
                                   CGColor(srgbRed: style.color.0, green: style.color.1, blue: style.color.2, alpha: style.color.3))
  }

  /// Characters drawn with the font of the character before them (combining marks, joiners,
  /// variation selectors), as every shaper does.
  private static func follows(_ c: UInt32) -> Bool {
    if c == 0x200D || c == 0x200C || (0xFE00...0xFE0F).contains(c) || (0xE0100...0xE01EF).contains(c) { return true }
    guard let scalar = Unicode.Scalar(c) else { return false }
    switch scalar.properties.generalCategory {
    case .nonspacingMark, .enclosingMark, .spacingMark: return true
    default: return false
    }
  }

  /// Line break tokenizers nobody is using. Making one builds the platform's break iterator from
  /// its rules (about 15 µs, most of the call for a short text); giving one another string does
  /// not, and finds the same breaks. Text is laid out on several threads at once and a tokenizer
  /// serves one string at a time, so a call takes one out and puts it back.
  private static let idleTokenizers = OSAllocatedUnfairLock(uncheckedState: [CFStringTokenizer]())
  nonisolated(unsafe) private static let noText = "" as CFString
  // Pin ICU's CSS `line-break: normal` rules instead of inheriting the host's system locale
  // (on macOS 26+, `en_US` without `@lb=normal` defaults to strict kinsoku and drops breaks before U+30FC).
  nonisolated(unsafe) private static let lineBreakLocale: CFLocale? =
    CFLocaleCreate(nil, CFLocaleIdentifier("en_US@lb=normal" as CFString))

  /// Unicode line break opportunities from CFStringTokenizer (the platform UAX #14 iterator).
  static func lineBreaks(_ text: UnsafePointer<UInt16>?, _ length: Int, _ out: UnsafeMutablePointer<Int>,
                         _ capacity: Int) -> Int {
    guard let text, length > 0,
          let string = CFStringCreateWithCharactersNoCopy(nil, text, length, kCFAllocatorNull) else { return 0 }
    let range = CFRange(location: 0, length: length)
    let tokenizer: CFStringTokenizer
    if let idle = idleTokenizers.withLockUnchecked({ $0.popLast() }) {
      CFStringTokenizerSetString(idle, string, range)
      tokenizer = idle
    } else {
      tokenizer = CFStringTokenizerCreate(nil, string, range, kCFStringTokenizerUnitLineBreak, lineBreakLocale)
    }
    var n = 0
    while n < capacity && CFStringTokenizerAdvanceToNextToken(tokenizer) != [] {
      let r = CFStringTokenizerGetCurrentTokenRange(tokenizer)
      if r.location > 0 && r.location < length { out[n] = r.location; n += 1 }
    }
    // `text` is the caller's for this call only: an idle tokenizer holds no string.
    CFStringTokenizerSetString(tokenizer, noText, CFRange(location: 0, length: 0))
    idleTokenizers.withLockUnchecked { if $0.count < 4 { $0.append(tokenizer) } }
    return n
  }

  static func draw(_ paragraph: UnsafeMutableRawPointer, _ lines: UnsafePointer<BakeTextLine>, _ count: Int,
                   _ x: Double, _ y: Double, _ target: UnsafeMutableRawPointer) {
    let p = Unmanaged<Paragraph>.fromOpaque(paragraph).takeUnretainedValue()
    let ctx = Unmanaged<CGContext>.fromOpaque(target).takeUnretainedValue()
    ctx.saveGState()
    // Chrome (Skia, axis-aligned text) draws each line at its baseline rounded half up to a whole
    // device px. The core snaps the view's origin to device px and gives a text view its
    // fractional block start in the top inset (bake-document ops::snap_specs), so rounding in the
    // view's device px here rounds the absolute baseline, as Chrome does.
    let scale = max(1, abs(Double(ctx.ctm.d)))
    let session = BakeGlyphPatches.session(for: target)
    for i in 0..<count {
      let l = lines[i]
      let line = CTTypesetterCreateLine(p.typesetter, CFRange(location: l.start, length: l.end - l.start))
      // To a device-px LayoutUnit first: a baseline exactly on a half device px (a top of 57.5
      // device px plus a whole-px ascent at 3x) arrives as 101.4999 through f32 insets and
      // thirds, and must round up as Chrome's 101.5 does.
      let device = ((y + l.baseline) * scale * 64).rounded() / 64
      let baseline = (device + 0.5).rounded(.down) / scale
      let origin = CGPoint(x: x + l.x, y: baseline)
      defer { if p.underlined { drawUnderlines(line, ctx, x: x + l.x, baseline: y + l.baseline) } }
      ctx.saveGState()
      defer { ctx.restoreGState() }
      baselineSpace(ctx, origin)
      guard p.oblique || !p.ellipsis.isEmpty else {
        if let session, BakeGlyphPatches.compose(line, ctx, session) { continue }
        CTLineDraw(line, ctx)
        continue
      }
      for run in CTLineGetGlyphRuns(line) as! [CTRun] {
        let attrs = CTRunGetAttributes(run) as NSDictionary
        // Oblique: x += y / 4 in glyph space (Skia's skew).
        ctx.textMatrix = CGAffineTransform(a: 1, b: 0, c: attrs[obliqueKey as String] != nil ? 0.25 : 0, d: 1, tx: 0, ty: 0)
        ctx.textPosition = .zero
        if attrs[ellipsisKey as String] != nil {
          drawEllipsis(run, p.ellipsis, ctx)
        } else {
          CTRunDraw(run, ctx, CFRange(location: 0, length: 0))
        }
      }
    }
    ctx.restoreGState()
  }

  /// Glyph rasterization for `-webkit-font-smoothing` (`BakePainter.setTextRasterization`): font
  /// smoothing (`smoothed`), anti-aliasing, and glyph origins that are not quantized to device
  /// pixels (Chromium positions glyphs at 1/4 device px).
  package static func setRasterization(_ ctx: CGContext, antialiased: Bool, smoothed: Bool) {
    ctx.setAllowsFontSmoothing(smoothed)
    ctx.setShouldSmoothFonts(smoothed)
    ctx.setShouldAntialias(antialiased)
    ctx.setAllowsFontSubpixelPositioning(true)
    ctx.setShouldSubpixelPositionFonts(true)
    ctx.setAllowsFontSubpixelQuantization(false)
    ctx.setShouldSubpixelQuantizeFonts(false)
  }

  /// Puts the y-down context's user space at a line's baseline origin, y up, for Core Text to
  /// draw the line at `textPosition` zero with the identity text matrix. Flipping the text
  /// matrix instead (`(1, -1)`) moved a right-to-left run that has vertical glyph offsets (GPOS
  /// marks: Arabic dots and harakat, Hebrew points) off its baseline, the whole run (an Arabic
  /// line 3 px low at 18 px, against Chromium). The CTM flip draws what a y-up context draws,
  /// pixel for pixel (BakeTextAppleTests BaselineTests).
  static func baselineSpace(_ ctx: CGContext, _ origin: CGPoint) {
    ctx.translateBy(x: origin.x, y: origin.y)
    ctx.scaleBy(x: 1, y: -1)
    ctx.textMatrix = .identity
    ctx.textPosition = .zero
  }
}

extension BakeTextCoreText {
  /// Underlines as Chromium draws them (`text-decoration-thickness`, `text-underline-position`
  /// and `-offset` auto), one rect per underlined run in the run's colour:
  /// - thickness T = max(1, font-size / 10) (TextDecorationThickness auto, ComputeThickness);
  /// - offset below the alphabetic baseline: max(1, ceil(T / 2)) (text_decoration_offset.cc
  ///   ComputeUnderlineOffsetAuto: whole-px ascent + gap, measured from the text's top);
  /// - snapped in the paint's CSS px (decoration_line_painter.cc DrawLineAsRect / SnapYAxis):
  ///   top = floor(y + 0.5), height = max(1, floor(T)).
  /// `baseline` is the line's unsnapped baseline. The snapping is in CSS px of the document, so
  /// the host draws with the context's user space in document coordinates
  /// (`BakePainter.drawText` `documentOrigin`).
  /// Measured against Chromium 159 with the parity face at 1x, 2x and 3x, 10-48 px:
  /// docs/design/text-underline.md.
  static func drawUnderlines(_ line: CTLine, _ ctx: CGContext, x: Double, baseline: Double) {
    for run in CTLineGetGlyphRuns(line) as! [CTRun] {
      let attrs = CTRunGetAttributes(run) as NSDictionary
      guard let size = (attrs[underlineKey as String] as? NSNumber)?.doubleValue else { continue }
      let range = CTRunGetStringRange(run)
      let start = CTLineGetOffsetForStringIndex(line, range.location, nil)
      let width = CTRunGetTypographicBounds(run, CFRange(location: 0, length: 0), nil, nil, nil)
      guard width > 0 else { continue }
      let thickness = max(1, size / 10)
      let gap = max(1, (thickness / 2).rounded(.up))
      let top = (baseline + gap + 0.5).rounded(.down)
      let height = max(1, thickness.rounded(.down))
      let color = attrs[kCTForegroundColorAttributeName as String].map { $0 as! CGColor } ?? CGColor(gray: 0, alpha: 1)
      ctx.setFillColor(color)
      ctx.fill(CGRect(x: x + Double(start), y: top, width: width, height: height))
    }
  }
}

/// Text bitmaps drawn from kept glyph pixels. Core Graphics rasterizes every glyph of a line each
/// time the line is drawn, at one of 128 horizontal positions per device pixel, and that is most
/// of what a text bitmap costs. A list draws the same glyphs in the same fonts and colours row
/// after row, so the pixels Core Graphics gave a glyph at a position (a "patch") are kept and
/// copied into the next bitmap that has the glyph there.
///
/// The pixels are Core Graphics' own. For a patch, Core Graphics draws the glyph alone into a
/// transparent bitmap of the same kind and its ink is copied out. It is copied into a text
/// bitmap only where Core Graphics draws those pixels:
/// - the same font, colour, scale and anti-aliasing, the same of the 128 positions (the position
///   Core Graphics takes is `floor((x + 0.001) * 128)` in device px), a baseline on a whole
///   device row: a whole-pixel move then moves the pixels and changes none;
/// - onto transparent pixels. Glyphs whose ink does not meet draw the same alone as in their
///   line. Where ink meets ink they may not (a script whose letters join does not), so a line
///   with one such glyph is not drawn here.
/// Every other line is left to Core Text as before: a run that is right to left, has a text
/// matrix, a stroke (synthetic bold), a colour outside sRGB or a colour-glyph font, glyphs off
/// the baseline (marks placed by the font) or larger than `maxEm`; and, in
/// `BakeTextCoreText.draw`, a paragraph with a synthetic oblique or an inserted ellipsis.
///
/// The rule above is what iOS 26 and 27 do (measured on 26.4 and 27.2), so only they use it
/// (`Mode.system`). A sample of the lines drawn this way is drawn again by Core Text and
/// compared (`selfChecks`): the sampled line shows Core Text's pixels either way, and one
/// difference turns the patches off for the process (`selfCheckDisables`).
///
/// Kept in `byteLimit` bytes, least recently used out first, one byte a pixel: a patch keeps its
/// alpha bytes and its colour's table from alpha to pixel, filled from the pixels themselves. A
/// glyph whose pixels do not fit the table (two pixels with one alpha and different colours) is
/// not kept, and its colour is drawn by Core Text from then on.
package enum BakeGlyphPatches {
  package enum Mode: Sendable {
    /// On where the position rule was measured (iOS 26 and 27), off elsewhere.
    case system
    case on
    case off
  }

  package struct Counts: Equatable, Sendable {
    /// Lines drawn here, and lines of a text bitmap left to Core Text.
    package var lines = 0
    package var plainLines = 0
    /// Glyphs of those lines that came from a kept patch, and patches made and kept.
    package var copied = 0
    package var made = 0
    /// Lines drawn a second time by Core Text and compared, and how many differed.
    package var selfChecks = 0
    package var selfCheckDisables = 0
    package var evictions = 0
    /// Now: patches kept and their bytes.
    package var patches = 0
    package var bytes = 0
  }

  package static var mode: Mode {
    get { lock.withLockUnchecked { $0.mode } }
    set { lock.withLockUnchecked { $0.mode = newValue; $0.refresh() } }
  }

  /// The bytes patches may take (4 MB).
  package static var byteLimit: Int {
    get { lock.withLockUnchecked { $0.limit } }
    set { lock.withLockUnchecked { $0.limit = newValue; $0.evict() } }
  }

  package static var counts: Counts {
    lock.withLockUnchecked {
      var c = $0.counts
      c.patches = $0.slots.count
      c.bytes = $0.bytes
      return c
    }
  }

  /// Forgets every patch and count, and a self-check's verdict.
  package static func reset() {
    lock.withLockUnchecked {
      $0.forget()
      $0.counts = Counts()
      $0.checked = 0
      $0.failed = false
      $0.refresh()
    }
  }

  /// Largest font size in device px drawn from patches (48 px at 3x): what the tests cover.
  static let maxEm = 144.0
  /// How close to the next position (in 1/128 px) a glyph may be and still be given one: the
  /// measured boundary is within 1e-11 of the rule's.
  static let edge = 1e-6
  /// Bitmaps up to this many bytes can be self-checked (three copies of the bitmap).
  static let maxCheckedBytes = 2 << 20
  static let maxFaces = 1024

  // MARK: What is kept

  /// A colour's pixel for each alpha byte (0: not seen yet). An entry is written once, under
  /// the lock, before a patch that has the alpha is handed out.
  final class Table {
    let rgba = UnsafeMutablePointer<UInt32>.allocate(capacity: 256)
    init() { rgba.initialize(repeating: 0, count: 256) }
    deinit { rgba.deallocate() }
  }

  /// A glyph's alpha bytes, rows top down, `dx`, `dy` px from (its origin's whole pixel, the
  /// baseline row). Empty for a glyph without ink.
  final class Patch {
    let dx: Int, dy: Int, width: Int, height: Int
    let alpha: UnsafeMutablePointer<UInt8>
    let table: Table
    init(dx: Int, dy: Int, width: Int, height: Int, table: Table) {
      self.dx = dx
      self.dy = dy
      self.width = width
      self.height = height
      self.table = table
      alpha = .allocate(capacity: max(1, width * height))
    }
    deinit { alpha.deallocate() }
    /// With the node, the dictionary entry and the object.
    var cost: Int { width * height + 96 }
  }

  /// What glyphs must share to share pixels, but the glyph and its position.
  struct FaceKey: Hashable {
    let font: CTFont
    let r, g, b, a: UInt64
    let scale: UInt64
    let rasterization: UInt8
    static func == (x: FaceKey, y: FaceKey) -> Bool {
      x.r == y.r && x.g == y.g && x.b == y.b && x.a == y.a && x.scale == y.scale && x.rasterization == y.rasterization
        && (x.font === y.font || CFEqual(x.font, y.font))
    }
    func hash(into h: inout Hasher) {
      h.combine(CFHash(font))
      h.combine(r ^ g &* 3 ^ b &* 5 ^ a &* 7 ^ scale)
    }
    /// The same without asking Core Foundation: the font object itself.
    func same(_ o: FaceKey) -> Bool {
      font === o.font && r == o.r && g == o.g && b == o.b && a == o.a && scale == o.scale && rasterization == o.rasterization
    }
  }

  final class Face {
    let id: UInt64
    let table = Table()
    /// Not a colour-glyph font, and no larger than `maxEm`.
    let usable: Bool
    /// Some glyph's pixels did not fit `table`. Lock held.
    var unfit = false
    init(id: UInt64, usable: Bool) {
      self.id = id
      self.usable = usable
    }
  }

  struct Node {
    var key: UInt64 = 0
    var patch: Patch?
    var newer: Int32 = -1
    var older: Int32 = -1
  }

  struct State {
    var mode = Mode.system
    var failed = false
    var limit = 4 << 20
    var faces: [FaceKey: Face] = [:]
    /// The faces asked for last, found without hashing a font.
    var recent: [(key: FaceKey, face: Face)] = []
    var nextRecent = 0
    var nextFace: UInt64 = 1
    var slots: [UInt64: Int32] = [:]
    var nodes: [Node] = []
    var free: [Int32] = []
    var newest: Int32 = -1
    var oldest: Int32 = -1
    var bytes = 0
    /// Changes when everything is forgotten: face ids start again.
    var epoch: UInt64 = 0
    var faceGeneration: UInt64 = 0
    /// Lines with a copied glyph so far (which ones are self-checked).
    var checked = 0
    var counts = Counts()

    mutating func refresh() {
      let on: Bool
      switch mode {
      case .on: on = true
      case .off: on = false
      case .system: on = BakeGlyphPatches.measured
      }
      BakeGlyphPatches.active = on && !failed
    }

    mutating func forget() {
      faces.removeAll(keepingCapacity: true)
      recent.removeAll(keepingCapacity: true)
      nextRecent = 0
      nextFace = 1
      slots.removeAll(keepingCapacity: true)
      nodes.removeAll(keepingCapacity: true)
      free.removeAll(keepingCapacity: true)
      newest = -1
      oldest = -1
      bytes = 0
      epoch &+= 1
    }

    mutating func unlink(_ i: Int32) {
      let n = nodes[Int(i)]
      if n.newer >= 0 { nodes[Int(n.newer)].older = n.older } else { newest = n.older }
      if n.older >= 0 { nodes[Int(n.older)].newer = n.newer } else { oldest = n.newer }
    }

    mutating func pushNewest(_ i: Int32) {
      nodes[Int(i)].newer = -1
      nodes[Int(i)].older = newest
      if newest >= 0 { nodes[Int(newest)].newer = i } else { oldest = i }
      newest = i
    }

    mutating func touch(_ i: Int32) {
      guard newest != i else { return }
      unlink(i)
      pushNewest(i)
    }

    mutating func insert(_ key: UInt64, _ patch: Patch) {
      guard slots[key] == nil, patch.cost <= limit else { return }
      let i: Int32
      if let f = free.popLast() {
        i = f
      } else {
        i = Int32(nodes.count)
        nodes.append(Node())
      }
      nodes[Int(i)].key = key
      nodes[Int(i)].patch = patch
      pushNewest(i)
      slots[key] = i
      bytes += patch.cost
      evict()
    }

    mutating func evict() {
      while bytes > limit, oldest >= 0 {
        let i = oldest
        unlink(i)
        let n = nodes[Int(i)]
        slots[n.key] = nil
        bytes -= n.patch?.cost ?? 0
        nodes[Int(i)] = Node()
        free.append(i)
        counts.evictions += 1
      }
    }

    /// The face of `key`, nil when the table of faces was full and everything was forgotten to
    /// make room (the caller's other faces are then of the epoch before).
    mutating func face(_ key: FaceKey) -> Face? {
      for r in recent where r.key.same(key) { return r.face }
      let face: Face
      if let f = faces[key] {
        face = f
      } else {
        guard faces.count < BakeGlyphPatches.maxFaces else {
          forget()
          return nil
        }
        let colour = CTFontGetSymbolicTraits(key.font).contains(.traitColorGlyphs)
        let em = Double(CTFontGetSize(key.font)) * Double(bitPattern: key.scale)
        face = Face(id: nextFace, usable: !colour && em <= BakeGlyphPatches.maxEm)
        nextFace += 1
        faces[key] = face
      }
      if recent.count < 8 {
        recent.append((key, face))
      } else {
        recent[nextRecent] = (key, face)
        nextRecent = (nextRecent + 1) & 7
      }
      return face
    }
  }

  static let lock = OSAllocatedUnfairLock(uncheckedState: State())
  /// `mode` resolved, and no self-check failed: read without the lock where a text bitmap starts.
  nonisolated(unsafe) static var active = measured

  /// Whether this system is one the position rule was measured on.
  static let measured: Bool = {
    #if os(iOS)
    let major = ProcessInfo.processInfo.operatingSystemVersion.majorVersion
    return major == 26 || major == 27
    #else
    return false
    #endif
  }()

  // MARK: A text bitmap

  /// A bitmap of a text bitmap's kind for Core Graphics to draw one glyph alone into. Every
  /// pixel is transparent between two glyphs.
  final class Scratch {
    static let side = 256
    let pixels: UnsafeMutablePointer<UInt32>
    let ctx: CGContext
    init?() {
      let bytes = UnsafeMutablePointer<UInt32>.allocate(capacity: Self.side * Self.side)
      bytes.initialize(repeating: 0, count: Self.side * Self.side)
      guard let space = CGColorSpace(name: CGColorSpace.sRGB),
            let context = CGContext(data: bytes, width: Self.side, height: Self.side, bitsPerComponent: 8, bytesPerRow: Self.side * 4,
                                    space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else {
        bytes.deallocate()
        return nil
      }
      pixels = bytes
      ctx = context
    }
    deinit { pixels.deallocate() }
  }

  /// Scratch bitmaps nobody is using (text is drawn on several threads at once).
  private static let idleScratches = OSAllocatedUnfairLock(uncheckedState: [Scratch]())

  /// The bitmap a thread is drawing text into (`composing`).
  struct Session {
    let target: UnsafeMutableRawPointer
    let pixels: UnsafeMutablePointer<UInt32>
    let width: Int, height: Int
    /// Pixels from one row to the next.
    let stride: Int
    let antialiased: Bool, smoothed: Bool
    var rasterization: UInt8 { (antialiased ? 1 : 0) | (smoothed ? 2 : 0) }
    /// Taken at the first glyph that has no patch.
    var scratch: Scratch?
  }

  private static let sessionKey: pthread_key_t = {
    var key = pthread_key_t()
    pthread_key_create(&key, nil)
    return key
  }()

  nonisolated(unsafe) private static let sRGB = CGColorSpace(name: CGColorSpace.sRGB)

  private static func isSRGB(_ space: CGColorSpace?) -> Bool {
    guard let space else { return false }
    if let sRGB, space === sRGB { return true }
    return space.name.map { CFEqual($0, CGColorSpace.sRGB) } ?? false
  }

  /// Runs `body`, which draws text into `ctx` through the core (`bake_text_layout_draw`); the
  /// lines it draws may come from patches. `ctx` is a bitmap context of the host's own
  /// (`BakeDeviceBitmap.image(drawing:)`: 8-bit premultiplied RGBA in sRGB, unclipped, nothing
  /// set but the text rasterization, which `antialiased` and `smoothed` repeat because a context
  /// cannot be asked); any other context is drawn as before.
  static func composing(in ctx: CGContext, antialiased: Bool, smoothed: Bool, _ body: () -> Void) {
    guard active, let data = ctx.data, ctx.bitsPerPixel == 32, ctx.bitsPerComponent == 8,
          ctx.bitmapInfo.rawValue == CGImageAlphaInfo.premultipliedLast.rawValue, ctx.bytesPerRow % 4 == 0,
          Int(bitPattern: data) % 4 == 0, isSRGB(ctx.colorSpace) else { return body() }
    var session = Session(target: Unmanaged.passUnretained(ctx).toOpaque(), pixels: data.assumingMemoryBound(to: UInt32.self),
                          width: ctx.width, height: ctx.height, stride: ctx.bytesPerRow / 4, antialiased: antialiased, smoothed: smoothed)
    withUnsafeMutablePointer(to: &session) { s in
      let outer = pthread_getspecific(sessionKey)
      pthread_setspecific(sessionKey, s)
      defer { pthread_setspecific(sessionKey, outer) }
      body()
    }
    if let scratch = session.scratch { idleScratches.withLockUnchecked { if $0.count < 2 { $0.append(scratch) } } }
  }

  /// The session of the context `target`, when this thread is in `composing` for it.
  static func session(for target: UnsafeMutableRawPointer) -> UnsafeMutablePointer<Session>? {
    guard let raw = pthread_getspecific(sessionKey) else { return nil }
    let s = raw.assumingMemoryBound(to: Session.self)
    return s.pointee.target == target ? s : nil
  }

  /// Whether every pixel of the scratch bitmaps nobody is using is transparent (tests).
  static var idleScratchesAreClear: Bool {
    idleScratches.withLockUnchecked { idle in
      idle.allSatisfy { s in (0..<Scratch.side * Scratch.side).allSatisfy { s.pixels[$0] == 0 } }
    }
  }

  private static func scratch(_ session: UnsafeMutablePointer<Session>) -> Scratch? {
    if let s = session.pointee.scratch { return s }
    guard let s = idleScratches.withLockUnchecked({ $0.popLast() }) ?? Scratch() else { return nil }
    BakeTextCoreText.setRasterization(s.ctx, antialiased: session.pointee.antialiased, smoothed: session.pointee.smoothed)
    session.pointee.scratch = s
    return s
  }

  // MARK: A line

  fileprivate struct RunFace {
    let font: CTFont
    let color: CGColor
    let key: FaceKey
    var face: Face?
    /// The pixel of each alpha byte in the patches this line made (`Table`, not shared yet).
    var seen: UnsafeMutablePointer<UInt32>?
    var unfit = false
  }

  fileprivate struct Item {
    let glyph: CGGlyph
    let run: Int32
    /// In the line's space (points, from its origin).
    let x: CGFloat
    /// Device px of the origin.
    var device = 0.0
    var key: UInt64 = 0
    /// The origin's whole pixel.
    var base = 0
    var patch: Patch?
    /// Made for this line: its pixels are in the line's own table (`RunFace.seen`) until the
    /// line is done.
    var fresh = false
  }

  private static func value(_ attributes: CFDictionary, _ key: CFString) -> UnsafeRawPointer? {
    CFDictionaryGetValue(attributes, Unmanaged.passUnretained(key).toOpaque())
  }

  /// Adds a run's glyphs to `items`. False when one is off the baseline, or one Core Text removed
  /// (0xFFFF, which it does not draw).
  private static func add(_ glyphs: UnsafePointer<CGGlyph>, _ positions: UnsafePointer<CGPoint>, _ count: Int, run: Int32,
                          to items: inout ContiguousArray<Item>) -> Bool {
    for g in 0..<count {
      guard positions[g].y == 0, glyphs[g] != 0xFFFF else { return false }
      items.append(Item(glyph: glyphs[g], run: run, x: positions[g].x))
    }
    return true
  }

  /// The patch of `glyph` in `run`'s font and colour at `scale`, its origin `fraction` device px
  /// right of a whole pixel: Core Graphics draws it alone into `scratch` and its ink is copied
  /// out. Nil when the glyph does not fit the scratch bitmap, its ink is not where its bounds
  /// say, or its pixels do not fit the colour's table (`run.unfit`).
  private static func make(_ glyph: CGGlyph, _ run: inout RunFace, scale: Double, fraction: Double, in scratch: Scratch) -> Patch? {
    guard let shared = run.face else { return nil }
    var glyph = glyph
    var bounds = CGRect.zero
    _ = CTFontGetBoundingRectsForGlyphs(run.font, .default, &glyph, &bounds, 1)
    guard !bounds.isNull, !bounds.isInfinite else { return nil }
    let side = Scratch.side
    let left = (Double(bounds.minX) * scale).rounded(.down), right = (Double(bounds.maxX) * scale).rounded(.up)
    let up = (Double(bounds.maxY) * scale).rounded(.up), down = (Double(bounds.minY) * scale).rounded(.down)
    guard right - left < Double(side - 8), up - down < Double(side - 8) else { return nil }
    // The origin's whole pixel and the baseline's row: the bounds start 3 px in, and the area
    // looked at is those bounds, one px more to the right (the fraction) and 3 px around.
    let ox = 3 - Int(left), oy = 3 + Int(up)
    let area = (x0: 0, y0: 0, x1: ox + Int(right) + 4, y1: oy - Int(down) + 3)
    let ctx = scratch.ctx
    ctx.saveGState()
    // Nothing is drawn outside the area that is looked at and cleared: ink the bounds do not
    // tell of is cut here, and then touches the area's border (below). Core Graphics counts
    // rows from the bottom.
    ctx.clip(to: CGRect(x: 0, y: side - area.y1, width: area.x1, height: area.y1))
    ctx.concatenate(CGAffineTransform(a: scale, b: 0, c: 0, d: scale, tx: Double(ox) + fraction, ty: Double(side - oy)))
    ctx.textMatrix = .identity
    ctx.textPosition = .zero
    ctx.setFillColor(run.color)
    var origin = CGPoint.zero
    CTFontDrawGlyphs(run.font, &glyph, &origin, 1, ctx)
    ctx.restoreGState()

    var x0 = Int.max, x1 = -1, y0 = Int.max, y1 = -1
    for y in area.y0..<area.y1 {
      let row = scratch.pixels + y &* side
      for x in area.x0..<area.x1 where row[x] != 0 {
        if x < x0 { x0 = x }
        if x > x1 { x1 = x }
        if y < y0 { y0 = y }
        y1 = y
      }
    }
    defer {
      for y in area.y0..<area.y1 { (scratch.pixels + y &* side).update(repeating: 0, count: area.x1) }
    }
    guard x1 >= 0 else { return Patch(dx: 0, dy: 0, width: 0, height: 0, table: shared.table) }
    // Ink at the border of the area: more of it may lie outside.
    guard x0 > area.x0, y0 > area.y0, x1 < area.x1 - 1, y1 < area.y1 - 1 else { return nil }
    let seen: UnsafeMutablePointer<UInt32>
    if let s = run.seen {
      seen = s
    } else {
      seen = .allocate(capacity: 256)
      seen.initialize(repeating: 0, count: 256)
      run.seen = seen
    }
    let patch = Patch(dx: x0 - ox, dy: y0 - oy, width: x1 - x0 + 1, height: y1 - y0 + 1, table: shared.table)
    var to = patch.alpha
    for y in y0...y1 {
      let row = scratch.pixels + y &* side
      for x in x0...x1 {
        let pixel = row[x]
        let alpha = Int(pixel >> 24)
        if alpha == 0 {
          if pixel != 0 { run.unfit = true }
        } else if seen[alpha] == 0 {
          seen[alpha] = pixel
        } else if seen[alpha] != pixel {
          run.unfit = true
        }
        to.pointee = UInt8(alpha)
        to += 1
      }
    }
    return run.unfit ? nil : patch
  }

  /// How far from a whole device row (device px) a baseline may be and still be drawn as on it.
  /// `BakeTextCoreText.draw` puts every baseline on a whole row of the document, but the view's
  /// place in the document is a sum of `Float` frames: a view at a third of a point is off by
  /// half a unit in the last place of each, times the scale (4e-6 device px for one frame under
  /// 64 pt at 3x, 1e-4 for one under 1,024 pt). Core Graphics takes the vertical position as it
  /// takes the horizontal one, `floor((y + 0.001) * 128)`: a baseline from 0.001 px below a row
  /// to 0.0068 px above it draws the row's pixels (`GlyphPatchTests`, which fails on a system
  /// where a baseline four times this far from a row draws others).
  static let rowSlack = 1e-4

  /// Draws `line` at the origin of `ctx`'s user space (`BakeTextCoreText.baselineSpace`) as
  /// `CTLineDraw` does. False when the line is not one drawn here: nothing was drawn.
  static func compose(_ line: CTLine, _ ctx: CGContext, _ session: UnsafeMutablePointer<Session>) -> Bool {
    let s = session.pointee
    let plain = { () -> Bool in
      lock.withLockUnchecked { $0.counts.plainLines += 1 }
      return false
    }
    let m = ctx.ctm
    guard m.b == 0, m.c == 0, m.a > 0, m.a == m.d, ctx.data == UnsafeMutableRawPointer(s.pixels) else { return plain() }
    // The baseline's device row: Core Graphics counts rows from the bottom.
    let row = m.ty.rounded()
    guard abs(m.ty - row) < rowSlack, abs(row) < 1e6, abs(m.tx) < 1e6 else { return plain() }
    let baseline = s.height - Int(row)
    let scale = Double(m.a)

    let total = CTLineGetGlyphCount(line)
    guard total > 0 else { return false }
    let runs = CTLineGetGlyphRuns(line)
    var faces = ContiguousArray<RunFace>()
    var items = ContiguousArray<Item>()
    items.reserveCapacity(total)
    for r in 0..<CFArrayGetCount(runs) {
      let run = unsafeBitCast(CFArrayGetValueAtIndex(runs, r), to: CTRun.self)
      let n = CTRunGetGlyphCount(run)
      guard n > 0 else { continue }
      let status = CTRunGetStatus(run)
      guard !status.contains(.rightToLeft), !status.contains(.hasNonIdentityMatrix) else { return plain() }
      let attributes = CTRunGetAttributes(run)
      guard let f = value(attributes, kCTFontAttributeName), CFGetTypeID(unsafeBitCast(f, to: CFTypeRef.self)) == CTFontGetTypeID(),
            let c = value(attributes, kCTForegroundColorAttributeName), CFGetTypeID(unsafeBitCast(c, to: CFTypeRef.self)) == CGColor.typeID,
            value(attributes, kCTStrokeWidthAttributeName) == nil else { return plain() }
      let font = Unmanaged<CTFont>.fromOpaque(f).takeUnretainedValue()
      let color = Unmanaged<CGColor>.fromOpaque(c).takeUnretainedValue()
      guard color.numberOfComponents == 4, isSRGB(color.colorSpace), let k = color.components else { return plain() }
      faces.append(RunFace(font: font, color: color,
                           key: FaceKey(font: font, r: Double(k[0]).bitPattern, g: Double(k[1]).bitPattern, b: Double(k[2]).bitPattern,
                                        a: Double(k[3]).bitPattern, scale: scale.bitPattern, rasterization: s.rasterization)))
      let index = Int32(faces.count - 1)
      let onBaseline: Bool
      if let glyphs = CTRunGetGlyphsPtr(run), let positions = CTRunGetPositionsPtr(run) {
        onBaseline = add(glyphs, positions, n, run: index, to: &items)
      } else {
        var glyphs = [CGGlyph](repeating: 0, count: n), positions = [CGPoint](repeating: .zero, count: n)
        CTRunGetGlyphs(run, CFRange(location: 0, length: n), &glyphs)
        CTRunGetPositions(run, CFRange(location: 0, length: n), &positions)
        onBaseline = add(glyphs, positions, n, run: index, to: &items)
      }
      guard onBaseline else { return plain() }
    }
    guard !items.isEmpty else { return false }

    // Where each glyph is: the position Core Graphics takes, and the whole pixel it is in.
    var cells = ContiguousArray<Int>(repeating: 0, count: items.count)
    for i in items.indices {
      let device = scale * Double(items[i].x) + Double(m.tx)
      guard abs(device) < 1e6 else { return plain() }
      let t = (device + 0.001) * 128
      let cell = t.rounded(.down)
      let part = t - cell
      // Too close to the next position to tell which one Core Graphics takes.
      guard part > edge, part < 1 - edge else { return plain() }
      items[i].device = device
      items[i].base = Int(cell) >> 7
      cells[i] = Int(cell) & 127
    }

    // The patches the cache has.
    var epoch: UInt64 = 0
    var check = false
    var copied = 0
    let known = lock.withLockUnchecked { st -> Bool in
      guard BakeGlyphPatches.active else { return false }
      let generation = bake_text_faces_generation()
      if generation != st.faceGeneration {
        // The app's `@font-face` faces changed: a family may now be another font.
        st.forget()
        st.faceGeneration = generation
      }
      for r in faces.indices {
        guard let face = st.face(faces[r].key), face.usable, !face.unfit else {
          st.counts.plainLines += 1
          return false
        }
        faces[r].face = face
      }
      for i in items.indices {
        let id = faces[Int(items[i].run)].face.unsafelyUnwrapped.id
        let key = id << 24 | UInt64(items[i].glyph) << 8 | UInt64(cells[i])
        items[i].key = key
        if let slot = st.slots[key] {
          items[i].patch = st.nodes[Int(slot)].patch
          st.touch(slot)
          copied += 1
        }
      }
      if copied > 0 {
        st.checked += 1
        check = st.checked <= 16 || st.checked & 255 == 0
      }
      st.counts.lines += 1
      st.counts.copied += copied
      epoch = st.epoch
      return true
    }
    guard known else { return false }

    // The glyphs it does not have, each drawn alone. Nothing is in the bitmap yet.
    var drawn = true
    var made: [(key: UInt64, patch: Patch, run: Int32)] = []
    for i in items.indices where items[i].patch == nil {
      let run = Int(items[i].run)
      guard !faces[run].unfit, let scratch = scratch(session),
            let patch = make(items[i].glyph, &faces[run], scale: scale, fraction: items[i].device - Double(items[i].base), in: scratch) else {
        drawn = false
        break
      }
      items[i].patch = patch
      items[i].fresh = true
      made.append((items[i].key, patch, items[i].run))
    }

    let byteCount = s.stride * s.height * 4
    check = check && drawn && byteCount <= maxCheckedBytes
    var before: UnsafeMutableRawPointer?
    if check {
      before = .allocate(byteCount: byteCount, alignment: 16)
      before?.copyMemory(from: s.pixels, byteCount: byteCount)
    }

    // Every glyph onto transparent pixels, or none: where ink meets ink Core Text draws the line.
    if drawn {
      var done = 0
      for i in items.indices {
        let patch = items[i].patch.unsafelyUnwrapped
        // An empty patch (a space) has no pixels and may have no table yet.
        let table = items[i].fresh ? faces[Int(items[i].run)].seen ?? patch.table.rgba : patch.table.rgba
        guard s.copy(patch, table, x: items[i].base + patch.dx, y: baseline + patch.dy) else {
          drawn = false
          break
        }
        done = i + 1
      }
      if !drawn {
        for i in 0..<done {
          let patch = items[i].patch.unsafelyUnwrapped
          s.clear(patch, x: items[i].base + patch.dx, y: baseline + patch.dy, upTo: (Int.max, 0))
        }
      }
    }

    var same = true
    if let before {
      if drawn {
        // Core Text draws the line over what was there before, and its pixels stay.
        let composed = UnsafeMutableRawPointer.allocate(byteCount: byteCount, alignment: 16)
        composed.copyMemory(from: s.pixels, byteCount: byteCount)
        UnsafeMutableRawPointer(s.pixels).copyMemory(from: before, byteCount: byteCount)
        ctx.textMatrix = .identity
        ctx.textPosition = .zero
        CTLineDraw(line, ctx)
        same = memcmp(s.pixels, composed, byteCount) == 0
        composed.deallocate()
      } else {
        check = false
      }
      before.deallocate()
    }

    if check || !drawn || !made.isEmpty {
      lock.withLockUnchecked { st in
        if !drawn {
          st.counts.lines -= 1
          st.counts.copied -= copied
          st.counts.plainLines += 1
        }
        if check {
          st.counts.selfChecks += 1
          if !same {
            st.counts.selfCheckDisables += 1
            st.failed = true
            st.forget()
            st.refresh()
          }
        }
        guard same, st.epoch == epoch else { return }
        for r in faces.indices {
          guard let face = faces[r].face else { continue }
          if let seen = faces[r].seen, !faces[r].unfit {
            let table = face.table.rgba
            for a in 1..<256 where seen[a] != 0 {
              if table[a] == 0 { table[a] = seen[a] } else if table[a] != seen[a] { faces[r].unfit = true }
            }
          }
          if faces[r].unfit { face.unfit = true }
        }
        for new in made where !faces[Int(new.run)].unfit {
          st.insert(new.key, new.patch)
          st.counts.made += 1
        }
      }
    }
    for r in faces.indices { faces[r].seen?.deallocate() }
    // A line Core Text drew for the comparison is drawn.
    return drawn
  }
}

extension BakeGlyphPatches.Session {
  /// Copies `patch` with its corner at (`x`, `y`), the part that is in the bitmap, its pixels
  /// from `table`. False when one of its pixels would land on a pixel that is not transparent:
  /// nothing is changed.
  fileprivate func copy(_ patch: BakeGlyphPatches.Patch, _ table: UnsafeMutablePointer<UInt32>, x: Int, y: Int) -> Bool {
    let x0 = max(0, x), x1 = min(width, x + patch.width), y0 = max(0, y), y1 = min(height, y + patch.height)
    guard x0 < x1, y0 < y1 else { return true }
    var r = y0
    while r < y1 {
      let from = patch.alpha + ((r &- y) &* patch.width &- x)
      let to = pixels + r &* stride
      var c = x0
      while c < x1 {
        let a = from[c]
        if a != 0 {
          if to[c] != 0 {
            clear(patch, x: x, y: y, upTo: (r, c))
            return false
          }
          to[c] = table[Int(a)]
        }
        c &+= 1
      }
      r &+= 1
    }
    return true
  }

  /// Takes back what `copy` wrote before it stopped at `end` (past the last row: all of it):
  /// those pixels were transparent.
  fileprivate func clear(_ patch: BakeGlyphPatches.Patch, x: Int, y: Int, upTo end: (row: Int, column: Int)) {
    let x0 = max(0, x), x1 = min(width, x + patch.width), y0 = max(0, y), y1 = min(height, y + patch.height)
    guard x0 < x1 else { return }
    var r = y0
    while r < y1, r <= end.row {
      let from = patch.alpha + ((r &- y) &* patch.width &- x)
      let to = pixels + r &* stride
      let stop = r == end.row ? end.column : x1
      var c = x0
      while c < stop {
        if from[c] != 0 { to[c] = 0 }
        c &+= 1
      }
      r &+= 1
    }
  }
}

/// Maps CSS font-family / weight / style / size to a CTFont. Generic and system families map to
/// the platform fonts WebKit uses (the rules of the Swift renderer's FontResolver).
@_spi(Testing) public enum CoreTextFontResolver {
  nonisolated(unsafe) private static var cache: [String: CTFont] = [:]
  nonisolated(unsafe) private static var chains: [String: Chain?] = [:]
  private static let lock = NSLock()

  /// The first available font of a CSS family list (metrics, line height; with `@font-face`
  /// faces the first chain entry that may draw U+0020, see `chain`).
  public static func font(families: [String], size: Double, weight: Int, italic: Bool) -> CTFont {
    let key = "\(families.joined(separator: ","))|\(size)|\(weight)|\(italic)"
    lock.lock()
    defer { lock.unlock() }
    refreshFaces()
    if let f = cache[key] { return f }
    let f = chainLocked(key, families: families, size: size, weight: weight, italic: italic).map { $0.entries[$0.primary].font }
      ?? make(families: families, size: size, weight: weight, italic: italic)
    cache[key] = f
    return f
  }

  /// A family list resolved with the app's `@font-face` faces: the per-character chain, in
  /// order (app faces matched by the core, `bake_text_faces_resolve`; families the app does not
  /// declare resolved here as before, dropped when not installed) and the first available font.
  public struct Chain {
    public struct Entry {
      public let font: CTFont
      /// `unicode-range` pairs (nil: every character).
      let ranges: [(UInt32, UInt32)]?
      /// Synthetic bold stroke, percent of the font size (nil: none).
      let strokePercent: Double?
      /// Synthetic oblique (drawn skewed, see `BakeTextCoreText.obliqueKey`).
      var oblique = false
      func covers(_ c: UInt32) -> Bool { ranges?.contains { $0.0 <= c && c <= $0.1 } ?? true }
    }
    public let entries: [Entry]
    public let primary: Int
    /// Whether characters may take different entries (more than one entry, or a unicode-range).
    var segmented: Bool { entries.count > 1 || entries.contains { $0.ranges != nil } }
  }

  /// The `@font-face` chain of a family list, nil when the list names no app face.
  /// `synthesis`: CSS `font-synthesis` (weight, style), whether a face that lacks the weight /
  /// style is drawn with a synthetic bold / oblique (Chromium's, paint only).
  public static func chain(families: [String], size: Double, weight: Int, italic: Bool,
                           synthesis: (weight: Bool, style: Bool) = (true, true)) -> Chain? {
    // No bundle declared faces (most apps): no key, no lock.
    if bake_text_faces_generation() == 0 { return nil }
    let key = "\(families.joined(separator: ","))|\(size)|\(weight)|\(italic)"
    lock.lock()
    defer { lock.unlock() }
    refreshFaces()
    return chainLocked(key, families: families, size: size, weight: weight, italic: italic, synthesis: synthesis)
  }

  private static func chainLocked(_ key: String, families: [String], size: Double, weight: Int, italic: Bool,
                                  synthesis: (weight: Bool, style: Bool) = (true, true)) -> Chain? {
    guard let faces else { return nil }
    let key = "\(key)|\(synthesis.weight)\(synthesis.style)"
    if let c = chains[key] { return c }
    let c = makeChain(faces, families: families, size: size, weight: weight, italic: italic, synthesis: synthesis)
    chains[key] = c
    return c
  }

  // ---- @font-face: the app faces (bake-text faces.rs), loaded unregistered -----------------

  /// The app faces snapshot and the fonts loaded from it (per face index; nil: no source loads).
  final class Faces {
    let handle: OpaquePointer
    var graphics: [Int: CGFont?] = [:]
    var ranges: [Int: [(UInt32, UInt32)]?] = [:]
    var weightAxis: [Int: Bool] = [:]
    init(_ handle: OpaquePointer) { self.handle = handle }
    deinit { bake_text_faces_release(handle) }
  }
  nonisolated(unsafe) private static var faces: Faces?
  nonisolated(unsafe) private static var facesGeneration: UInt64 = 0

  /// Picks up faces registered since the last call (a root opened a bundle). Lock held.
  private static func refreshFaces() {
    let generation = bake_text_faces_generation()
    guard generation != facesGeneration else { return }
    var g: UInt64 = 0
    let handle = bake_text_faces_current(&g)
    faces = handle.map { Faces($0) }
    facesGeneration = g
    cache.removeAll()
    chains.removeAll()
    BakeTextCoreText.forgetXHeights()
  }

  private static func makeChain(_ faces: Faces, families: [String], size: Double, weight: Int, italic: Bool,
                                synthesis: (weight: Bool, style: Bool)) -> Chain? {
    let resolved = resolveEntries(faces, families: families, size: size, weight: weight, italic: italic, synthesis: synthesis)
    guard !resolved.isEmpty else { return nil }
    var entries: [Chain.Entry] = []
    var primary: Int?
    for e in resolved {
      if e.face >= 0 {
        let face = Int(e.face)
        guard let font = appFont(faces, face, size: size, weight: e.weight) else { continue }
        let ranges = faceRanges(faces, face)
        if primary == nil && (ranges?.contains { $0.0 <= 0x20 && 0x20 <= $0.1 } ?? true) { primary = entries.count }
        entries.append(Chain.Entry(font: font, ranges: ranges, strokePercent: e.synthetic_bold != 0 ? fakeBoldPercent(size) : nil,
                                   oblique: e.synthetic_oblique != 0))
      } else if Int(e.family) < families.count,
                let font = platform(families[Int(e.family)], size: size, weight: weight, italic: italic) {
        if primary == nil { primary = entries.count }
        entries.append(Chain.Entry(font: font, ranges: nil, strokePercent: nil))
      }
    }
    if primary == nil {
      primary = entries.count
      entries.append(Chain.Entry(font: serif(size: size, weight: weight, italic: italic), ranges: nil, strokePercent: nil))
    }
    return Chain(entries: entries, primary: primary!)
  }

  /// `bake_text_faces_resolve` for a family list (empty: no app family in it).
  private static func resolveEntries(_ faces: Faces, families: [String], size: Double, weight: Int, italic: Bool,
                                     synthesis: (weight: Bool, style: Bool)) -> [BakeTextFaceEntry] {
    let utf8 = families.map { ContiguousArray($0.utf8) }
    var bases: [UnsafeMutablePointer<UInt8>] = []
    defer { bases.forEach { $0.deallocate() } }
    var strs: [BakeTextStr] = []
    for bytes in utf8 {
      let p = UnsafeMutablePointer<UInt8>.allocate(capacity: max(1, bytes.count))
      bytes.withUnsafeBufferPointer { b in if let base = b.baseAddress { p.initialize(from: base, count: b.count) } }
      bases.append(p)
      strs.append(BakeTextStr(ptr: p, len: bytes.count))
    }
    return strs.withUnsafeBufferPointer { buf -> [BakeTextFaceEntry] in
      guard let base = buf.baseAddress else { return [] }
      var style = BakeTextStyle(families: base, family_count: buf.count, font_size: size, letter_spacing: 0,
                               color: (0, 0, 0, 1), font_weight: Int32(weight), italic: italic ? 1 : 0, underline: 0, line_through: 0,
                               ellipsis: 0,
                               no_synthesis: (synthesis.weight ? 0 : UInt8(BAKE_TEXT_NO_WEIGHT_SYNTHESIS))
                                 | (synthesis.style ? 0 : UInt8(BAKE_TEXT_NO_STYLE_SYNTHESIS)))
      var out = [BakeTextFaceEntry](repeating: BakeTextFaceEntry(), count: 32)
      var count = bake_text_faces_resolve(faces.handle, &style, &out, out.count)
      if count > out.count {
        out = [BakeTextFaceEntry](repeating: BakeTextFaceEntry(), count: count)
        count = bake_text_faces_resolve(faces.handle, &style, &out, out.count)
      }
      return Array(out.prefix(count))
    }
  }

  /// Skia's fake bold outset (SkScalerContext: text size times 1/24 at 9 px .. 1/32 at 36 px),
  /// as a CoreText stroke width in percent of the size.
  private static func fakeBoldPercent(_ size: Double) -> Double {
    let t = min(1, max(0, (size - 9) / 27))
    return (1.0 / 24 + t * (1.0 / 32 - 1.0 / 24)) * 100
  }

  private static func faceRanges(_ faces: Faces, _ face: Int) -> [(UInt32, UInt32)]? {
    if let r = faces.ranges[face] { return r }
    var buf = [UInt32](repeating: 0, count: 2 * 64)
    var n = bake_text_faces_ranges(faces.handle, face, &buf, 64)
    if n > 64 {
      buf = [UInt32](repeating: 0, count: 2 * n)
      n = bake_text_faces_ranges(faces.handle, face, &buf, n)
    }
    let pairs = (0..<n).map { (buf[2 * $0], buf[2 * $0 + 1]) }
    let r: [(UInt32, UInt32)]? = pairs.count == 1 && pairs[0] == (0, 0x10FFFF) ? nil : pairs
    faces.ranges[face] = r
    return r
  }

  /// Every face source loaded in this process, by file path or `local()` name, kept for the
  /// process's lifetime. A CTFont made from one at a `wght` (CoreText's variation instance) reads
  /// the source's font data without keeping its CGFont: when a root opening a bundle replaced the
  /// faces (`refreshFaces`) and the last CGFont went, a font still being measured on another
  /// thread (a prewarm) read freed memory. Faces of all generations share these. Resolver lock held.
  nonisolated(unsafe) private static var loadedSources: [String: CGFont] = [:]

  /// The face's first loadable source as a CGFont (never registered with the font manager: no
  /// other app, root or `font-family` lookup sees it).
  private static func graphicsFont(_ faces: Faces, _ face: Int) -> CGFont? {
    if let g = faces.graphics[face] { return g }
    var g: CGFont?
    var index = 0
    while g == nil {
      var kind: UInt8 = 0
      var buf = [UInt8](repeating: 0, count: 1024)
      var len = bake_text_faces_source(faces.handle, face, index, &kind, &buf, buf.count)
      if len < 0 { break }  // SIZE_MAX: no more sources
      if len > buf.count {
        buf = [UInt8](repeating: 0, count: len)
        len = bake_text_faces_source(faces.handle, face, index, &kind, &buf, buf.count)
      }
      let text = String(decoding: buf.prefix(len), as: UTF8.self)
      let file = kind == UInt8(BAKE_TEXT_FACE_SOURCE_FILE)
      let key = (file ? "file:" : "local:") + text
      if let kept = loadedSources[key] {
        g = kept
      } else {
        if file {
          if let provider = CGDataProvider(url: URL(fileURLWithPath: text) as CFURL) { g = CGFont(provider) }
        } else {
          g = localFont(text)
        }
        if let g { loadedSources[key] = g }
      }
      index += 1
    }
    faces.graphics[face] = g
    return g
  }

  /// `local(name)`: an installed font whose full or PostScript name is `name`.
  private static func localFont(_ name: String) -> CGFont? {
    let f = CTFontCreateWithName(name as CFString, 12, nil)
    let ps = CTFontCopyPostScriptName(f) as String
    let full = CTFontCopyFullName(f) as String
    guard ps.caseInsensitiveCompare(name) == .orderedSame || full.caseInsensitiveCompare(name) == .orderedSame else { return nil }
    return CTFontCopyGraphicsFont(f, nil)
  }

  private static let wghtTag = 0x7767_6874  // 'wght'

  /// An app face at `size`: `wght` = the core's used weight when the font has the axis.
  private static func appFont(_ faces: Faces, _ face: Int, size: Double, weight: Double) -> CTFont? {
    guard let g = graphicsFont(faces, face) else { return nil }
    let desc = hasWeightAxis(faces, face, g)
      ? CTFontDescriptorCreateWithAttributes([kCTFontVariationAttribute: [wghtTag: weight]] as CFDictionary)
      : nil
    return CTFontCreateWithGraphicsFont(g, size, nil, desc)
  }

  /// Whether the face has a `wght` axis, found by its tag: the axis *name* is the font's own
  /// display string ("Weight" in Geist, Inter and most shipped fonts), the tag only when the font
  /// has no name record for it.
  private static func hasWeightAxis(_ faces: Faces, _ face: Int, _ g: CGFont) -> Bool {
    if let known = faces.weightAxis[face] { return known }
    let probe = CTFontCreateWithGraphicsFont(g, 12, nil, nil)
    let axes = (CTFontCopyVariationAxes(probe) as? [[CFString: Any]]) ?? []
    let has = axes.contains { ($0[kCTFontVariationAxisIdentifierKey] as? NSNumber)?.intValue == wghtTag }
    faces.weightAxis[face] = has
    return has
  }

  /// The first installed family of the list, with the later installed ones as its cascade list:
  /// a character the first one has no glyph for takes the next family that has it, in CSS order,
  /// before Core Text's system fallback (CSS Fonts 4 font matching, as Chromium).
  private static func make(families: [String], size: Double, weight: Int, italic: Bool) -> CTFont {
    let found = families.compactMap { platform($0, size: size, weight: weight, italic: italic) }
    guard let first = found.first else { return serif(size: size, weight: weight, italic: italic) }
    guard found.count > 1 else { return first }
    let cascade = found.dropFirst().map { CTFontCopyFontDescriptor($0) }
    let desc = CTFontDescriptorCreateCopyWithAttributes(CTFontCopyFontDescriptor(first),
                                                        [kCTFontCascadeListAttribute: cascade] as CFDictionary)
    return CTFontCreateWithFontDescriptor(desc, size, nil)
  }

  /// One CSS family name as a platform font (generic and system families included); nil when
  /// the family is not installed.
  private static func platform(_ raw: String, size: Double, weight: Int, italic: Bool) -> CTFont? {
    let name = raw.trimmingCharacters(in: CharacterSet(charactersIn: "\"' "))
    switch name.lowercased() {
    case "system-ui", "-apple-system", "blinkmacsystemfont", "ui-sans-serif", "ui-rounded":
      return system(size: size, weight: weight, italic: italic)
    case "ui-monospace", "monospace", "sf mono", "sfmono-regular":
      return named("Menlo", size: size, weight: weight, italic: italic) ?? system(size: size, weight: weight, italic: italic)
    case "sans-serif":
      return named("Helvetica", size: size, weight: weight, italic: italic) ?? system(size: size, weight: weight, italic: italic)
    case "serif", "times", "-webkit-standard":
      return serif(size: size, weight: weight, italic: italic)
    default:
      return named(name, size: size, weight: weight, italic: italic)
    }
  }

  /// The default serif face: "Times" on macOS, "Times New Roman" on iOS (which has no "Times").
  private static func serif(size: Double, weight: Int, italic: Bool) -> CTFont {
    named("Times", size: size, weight: weight, italic: italic)
      ?? named("Times New Roman", size: size, weight: weight, italic: italic)
      ?? system(size: size, weight: weight, italic: italic)
  }

  private static func system(size: Double, weight: Int, italic: Bool) -> CTFont {
    #if canImport(AppKit)
    var f = NSFont.systemFont(ofSize: size, weight: platformWeight(weight)) as CTFont
    #else
    var f = UIFont.systemFont(ofSize: size, weight: platformWeight(weight)) as CTFont
    #endif
    if italic, let i = CTFontCreateCopyWithSymbolicTraits(f, size, nil, .traitItalic, .traitItalic) { f = i }
    return f
  }

  /// A font of `family` closest to the weight; nil if the family is not installed.
  private static func named(_ family: String, size: Double, weight: Int, italic: Bool) -> CTFont? {
    let traits: [CFString: Any] = [kCTFontWeightTrait: normalizedWeight(weight),
                                   kCTFontSymbolicTrait: italic ? CTFontSymbolicTraits.traitItalic.rawValue : 0]
    let desc = CTFontDescriptorCreateWithAttributes([kCTFontFamilyNameAttribute: family,
                                                     kCTFontTraitsAttribute: traits] as CFDictionary)
    let f = CTFontCreateWithFontDescriptor(desc, size, nil)
    let got = CTFontCopyFamilyName(f) as String
    return got.caseInsensitiveCompare(family) == .orderedSame ? f : nil
  }

  private static func normalizedWeight(_ w: Int) -> Double {
    switch w {
    case ..<150: -0.8
    case ..<250: -0.6
    case ..<350: -0.4
    case ..<450: 0
    case ..<550: 0.23
    case ..<650: 0.3
    case ..<750: 0.4
    case ..<850: 0.56
    default: 0.62
    }
  }

  #if canImport(AppKit)
  private static func platformWeight(_ w: Int) -> NSFont.Weight {
    [.ultraLight, .thin, .light, .regular, .medium, .semibold, .bold, .heavy, .black][min(8, max(0, w / 100 - 1))]
  }
  #else
  private static func platformWeight(_ w: Int) -> UIFont.Weight {
    [.ultraLight, .thin, .light, .regular, .medium, .semibold, .bold, .heavy, .black][min(8, max(0, w / 100 - 1))]
  }
  #endif
}
