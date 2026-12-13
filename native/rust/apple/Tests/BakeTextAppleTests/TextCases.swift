import Foundation

/// Text inputs (scripts, fonts, white-space, alignment, runs) the CoreText tests run through the
/// Rust layout at `widths`. (They were also compared with the frozen Swift `TextBlock` until the
/// Swift core was removed; Chromium is the reference now: ChromiumCorpusTests and bake-text's own
/// Chromium goldens.)
enum TextCases {
  struct Case {
    var name: String
    var runs: [TextRun]
    var block: ComputedStyle

    init(_ name: String, _ text: String, _ s: ComputedStyle) {
      self.name = name; runs = [TextRun(text: text, style: s)]; block = s
    }
    init(_ name: String, runs: [(String, ComputedStyle)], block: ComputedStyle) {
      self.name = name; self.runs = runs.map { TextRun(text: $0.0, style: $0.1) }; self.block = block
    }
  }

  static let english = "BakeNative renders native screens from web-standard CSS. Scaffold an app, mount a component, "
    + "and the .tsrx essentials: x ( y ) z, \"quoted\", state-of-the-art layout at 1,234.56 px — "
    + "see https://octapusjs.dev/docs/guides/native-modules for details!"
  static let korean = "옥타푸스는 웹 표준 CSS로 네이티브 화면을 그리는 프레임워크입니다. 한국어 문장도 브라우저와 같은 규칙으로 줄을 바꿉니다."
  static let japanese = "日本語のテキストは文字ごとに改行できます。「括弧」や、句読点の前後も確認します。"
  static let chinese = "中文文本Mixed with English单词和数字123，还有标点符号。"
  static let emoji = "Hello 👋🏽 world 👨‍👩‍👧‍👦 family 🇰🇷 flag ❤️ love 🎉🎊 party 👍 ok"

  static let cases: [Case] = [
    Case("latin system 13.12", "Scaffold an app, mount a component, and the .tsrx essentials.", style(["system-ui"], 13.12)),
    Case("latin system 16", english, style()),
    Case("latin serif 16", english, style(["serif"], 16)),
    Case("latin default family", english, style(["Times"], 17)),
    Case("helvetica bold 14", english, style(["sans-serif"], 14, weight: 700)),
    Case("named family fallback", english, style(["\"Not A Font\"", "Georgia", "serif"], 15)),
    Case("monospace 12", "let x = foo(bar, baz); // a comment that wraps somewhere in the middle", style(["monospace"], 12)),
    Case("system italic 15", english, style(["system-ui"], 15, italic: true)),
    Case("system light 11.5", english, style(["-apple-system"], 11.5, weight: 300)),
    Case("system black 32", "Big black heading text", style(["system-ui"], 32, weight: 900)),
    Case("korean 16", korean, style()),
    Case("korean serif 14", korean, style(["serif"], 14)),
    Case("japanese 16", japanese, style()),
    Case("chinese mixed 15", chinese, style(["system-ui"], 15)),
    Case("emoji 16", emoji, style()),
    Case("emoji 24", emoji, style(["system-ui"], 24)),
    Case("arabic", "مرحبا بالعالم hello عالم جميل", style(["system-ui"], 16)),
    Case("letter-spacing +2", "Letter spaced heading text across lines", style(["system-ui"], 20, letterSpacing: 2)),
    Case("letter-spacing -0.5", "Tight tracking with negative letter spacing on a long line", style(["system-ui"], 16, letterSpacing: -0.5)),
    Case("letter-spacing korean", korean, style(["system-ui"], 16, letterSpacing: 1.5)),
    Case("underline", "Underlined link text that wraps across a few lines", style(["system-ui"], 16, underline: true)),
    Case("line-height px", english, style(["system-ui"], 14, lineHeight: .px(24))),
    Case("line-height factor", english, style(["serif"], 14, lineHeight: .factor(1.5))),
    Case("align center", english, style(["system-ui"], 14, align: .center)),
    Case("align right", english, style(["system-ui"], 14, align: .right)),
    Case("pre", "line one\n  indented two\nthree   spaces\n", style(["monospace"], 13, whiteSpace: .pre)),
    Case("pre-wrap", "pre-wrap keeps   spaces\nand wraps long lines when needed ok\n\nblank above", style(["system-ui"], 14, whiteSpace: .preWrap)),
    Case("pre-line", "pre-line\ncollapses spaces but keeps\nnewlines", style(["system-ui"], 14, whiteSpace: .preLine)),
    Case("nowrap", "nowrap text never wraps at all even when long", style(["system-ui"], 14, whiteSpace: .nowrap)),
    Case("break-spaces", "break spaces   wrap like pre-wrap here", style(["system-ui"], 14, whiteSpace: .breakSpaces)),
    Case("empty", "", style()),
    Case("newline only", "\n", style(["system-ui"], 16, whiteSpace: .pre)),
    Case("single char", "a", style()),
    Case("leading space", " leading space", style()),
    Case("trailing spaces", "trailing   ", style()),
    Case("long word", "Supercalifragilisticexpialidocious word", style(["system-ui"], 13.12)),
    Case("ideographic space", "全角\u{3000}スペース\u{3000}", style()),
    Case("mixed runs", runs: [
      ("Bold intro ", style(["system-ui"], 16, weight: 700)),
      ("serif italic middle text ", style(["serif"], 18, italic: true)),
      ("mono code() ", style(["monospace"], 13)),
      ("한국어 끝 ", style(["system-ui"], 16)),
      ("spaced", style(["system-ui"], 16, letterSpacing: 3, underline: true)),
    ], block: style(["system-ui"], 16)),
    Case("mixed sizes", runs: [
      ("small ", style(["system-ui"], 10)), ("BIG ", style(["system-ui"], 30)), ("medium text here", style(["system-ui"], 16)),
    ], block: style(["system-ui"], 16, lineHeight: .factor(1.2))),
    Case("pre tabs", "a\tbb\tccc\td\nx\ty\n\tlead", style(["system-ui"], 14, whiteSpace: .pre)),
    Case("pre-wrap tabs", "wide text\tx\t\ty and more words after the tabs", style(["system-ui"], 14, whiteSpace: .preWrap)),
    Case("trailing nbsp", "price:\u{00A0}100\u{00A0}", style()),
    Case("nbsp words", "keep\u{00A0}these\u{00A0}together but not these words", style()),
  ]

  static let widths: [Double] = [0.5, 1, 20, 37, 50, 64, 80, 100, 128, 150, 200, 256, 308, 400, 1000]
}
