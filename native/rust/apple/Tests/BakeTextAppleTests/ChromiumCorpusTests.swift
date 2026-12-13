import CoreText
import Foundation
import Testing
@_spi(Testing) @testable import BakeTextCoreText

@Suite struct ChromiumCorpusTests {
  struct Corpus: Decodable {
    var font: String
    var cases: [Sample]
  }

  struct Sample: Decodable {
    var id: String
    var text: String?
    var runs: [Run]?
    var style: Style
    var expected: [Expectation]
  }

  struct Run: Decodable {
    var text: String
    var fontSize: Double?
    var letterSpacing: Double?
    var underline: Bool?
  }

  struct Style: Decodable {
    var fontSize: Double
    var lineHeight: Double
    var whiteSpace: String?
    var textAlign: String?
    var letterSpacing: Double?
    var underline: Bool?
    var wordBreak: String?
    var overflowWrap: String?

    func computed(font: String, run: Run? = nil) -> ComputedStyle {
      var s = BakeTextAppleTests.style([font], run?.fontSize ?? fontSize,
        letterSpacing: run?.letterSpacing ?? letterSpacing ?? 0,
        underline: run?.underline ?? underline ?? false,
        lineHeight: .px(lineHeight),
        whiteSpace: CSSWhiteSpace(rawValue: whiteSpace ?? "normal")!,
        align: CSSTextAlign(rawValue: textAlign ?? "start")!)
      // As the Rust corpus test (bake-text-corpus `line_breaking`): `word-break: break-word` is
      // normal + overflow-wrap anywhere.
      switch wordBreak ?? "normal" {
      case "break-all": s.wordBreak = 1
      case "keep-all": s.wordBreak = 2
      case "break-word": s.overflowWrap = 2
      default: break
      }
      switch overflowWrap ?? "normal" {
      case "break-word" where s.overflowWrap == 0: s.overflowWrap = 1
      case "anywhere": s.overflowWrap = 2
      default: break
      }
      return s
    }
  }

  struct Expectation: Decodable {
    var width: Double?
    var lineStarts: [Int]
    var lineCount: Int
    var size: [Double]
  }

  @Test func matchesChromium() throws {
    let directory = URL(fileURLWithPath: #filePath)
      .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
      .appendingPathComponent("../crates/bake-text/corpus").standardizedFileURL
    let corpus = try JSONDecoder().decode(Corpus.self, from: Data(contentsOf: directory.appendingPathComponent("chromium.json")))
    let font = directory.appendingPathComponent("fonts/BakeCorpusSans-Regular.ttf")
    var registrationError: Unmanaged<CFError>?
    let registered = CTFontManagerRegisterFontsForURL(font as CFURL, .process, &registrationError)
    try #require(registered, "\(String(describing: registrationError?.takeRetainedValue()))")

    // DOM Range widths and CoreText can round glyph advances differently; allow a quarter px.
    let tolerance = 0.25
    var breakFailures: [String] = []
    var metricFailures: [String] = []
    var maxWidthDelta = 0.0
    var comparisons = 0
    for sample in corpus.cases {
      let block = sample.style.computed(font: corpus.font)
      let runs = sample.runs?.map {
        TextRun(text: $0.text, style: sample.style.computed(font: corpus.font, run: $0))
      } ?? [TextRun(text: sample.text!, style: block)]
      for run in runs where !run.text.isEmpty {
        let face = CoreTextFontResolver.font(families: [corpus.font], size: run.style.fontSize, weight: 400, italic: false)
        let attr = NSAttributedString(string: run.text, attributes: [NSAttributedString.Key(kCTFontAttributeName as String): face])
        let glyphRuns = CTLineGetGlyphRuns(CTLineCreateWithAttributedString(attr)) as! [CTRun]
        for glyphRun in glyphRuns {
          let fonts = CTRunGetAttributes(glyphRun) as NSDictionary
          let glyphFont = fonts[kCTFontAttributeName] as! CTFont
          #expect(CTFontCopyPostScriptName(glyphFont) as String == "BakeCorpusSans-Regular", "\(sample.id)")
        }
      }
      let layout = RustText(runs: runs, block: block)
      for expected in sample.expected {
        let context = "\(sample.id) width=\(expected.width.map { String($0) } ?? "max-content")"
        let starts = layout.starts(expected.width)
        if starts != expected.lineStarts || starts.count != expected.lineCount {
          breakFailures.append("\(context): Chromium \(expected.lineStarts) CoreText \(starts)")
        }
        let size = layout.measure(expected.width)
        let delta = abs(size.width - expected.size[0])
        maxWidthDelta = max(maxWidthDelta, delta)
        if delta > tolerance || size.height != expected.size[1] {
          metricFailures.append("\(context): Chromium \(expected.size) CoreText [\(size.width), \(size.height)]")
        }
        comparisons += 1
      }
    }
    print("Chromium corpus: \(corpus.cases.count) cases, \(comparisons) checks, \(breakFailures.count) break differences, \(metricFailures.count) metric differences, max width delta \(maxWidthDelta) px")
    for mismatch in breakFailures { print("BREAK \(mismatch)") }
    for mismatch in metricFailures { print("METRIC \(mismatch)") }
    #expect(breakFailures.isEmpty)
    #expect(metricFailures.isEmpty)
  }
}
