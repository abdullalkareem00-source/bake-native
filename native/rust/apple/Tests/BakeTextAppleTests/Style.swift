import Foundation

// The CSS text inputs the tests describe (the subset of the frozen Swift core's ComputedStyle
// that reaches bake-text), handed to the Rust layout through the C ABI (Support.swift).

struct RGBA: Equatable {
  var r: Double, g: Double, b: Double, a: Double
  init(r: Double, g: Double, b: Double, a: Double = 1) { self.r = r; self.g = g; self.b = b; self.a = a }
}

enum CSSLineHeight: Equatable { case normal, px(Double), factor(Double) }
enum CSSWhiteSpace: String { case normal, nowrap, pre, preWrap = "pre-wrap", preLine = "pre-line", breakSpaces = "break-spaces" }
enum CSSTextAlign: String { case start, left, center, right, end, justify }

struct ComputedStyle {
  var fontFamily: [String] = ["system-ui"]
  var fontSize = 16.0
  var fontWeight = 400
  var italic = false
  var letterSpacing = 0.0
  var underlineInEffect = false
  var lineThroughInEffect = false
  var color = RGBA(r: 0, g: 0, b: 0)
  var lineHeight = CSSLineHeight.normal
  var whiteSpace = CSSWhiteSpace.normal
  var textAlign = CSSTextAlign.start
  /// `BakeTextBlock.word_break` / `overflow_wrap` codes (normal 0; break-all 1, keep-all 2;
  /// break-word 1, anywhere 2).
  var wordBreak: UInt8 = 0
  /// `direction: rtl` (the paragraph's base direction).
  var rtl = false
  var overflowWrap: UInt8 = 0
  /// CSS `font-synthesis` (weight, style): `none` turns synthetic bold / oblique off.
  var synthesis: (weight: Bool, style: Bool) = (true, true)
}

struct TextRun {
  var text: String
  var style: ComputedStyle
  /// The ellipsis the core inserted (`BakeTextStyle.ellipsis`).
  var ellipsis = false
}
