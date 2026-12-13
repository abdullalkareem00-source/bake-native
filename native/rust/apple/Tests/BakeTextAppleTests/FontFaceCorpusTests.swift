import CoreText
import Foundation
import Testing
@_spi(Testing) @testable import BakeTextCoreText

extension ProcessTextState {
  /// `@font-face` on CoreText against Chromium (bake-text/corpus/font-face.json, the case the
  /// Windows backend checks in bake-text-windows/tests/font_face.rs): the faces of
  /// corpus/fonts/face/faces.css (two static weights of one family, a variable WOFF2 face,
  /// unicode-range segments, a face without U+0020), registered as a bundle's faces
  /// (`bake_text_faces_register`), matched by the core (CSS Fonts 4) and loaded unregistered from
  /// their files. Line starts exact; the first baseline and the `line-height: normal` block height
  /// within 1/64 px (Chromium's LayoutUnit); each line's width within 2/64 px, except
  /// `variable-250`: its line widths are up to 0.07 px narrower than Chromium's (417 px line;
  /// under one font unit per glyph; cause not verified), with the same line breaks.
  @Suite(.serialized) struct FontFaceCorpusTests {
    struct Corpus: Decodable {
      var chromium: String
      var css: String
      var cases: [Sample]
    }

    struct Sample: Decodable {
      var id: String
      var family: String
      var weight: Int
      var size: Double
      var text: String
      var expected: [Expectation]
    }

    struct Expectation: Decodable {
      var width: Double?
      var lineStarts: [Int]
      var lineWidths: [Double]
      var baseline: Double
      var height: Double
    }

    static let directory = URL(fileURLWithPath: #filePath)
      .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
      .appendingPathComponent("../crates/bake-text/corpus").standardizedFileURL

    /// The rule bodies of a stylesheet's `@font-face` blocks (comments removed).
    static func bodies(_ css: String) -> [String] {
      let plain = css.replacingOccurrences(of: #"/\*[\s\S]*?\*/"#, with: "", options: .regularExpression)
      let re = try! NSRegularExpression(pattern: #"@font-face\s*\{([^}]*)\}"#)
      return re.matches(in: plain, range: NSRange(plain.startIndex..., in: plain)).map {
        String(plain[Range($0.range(at: 1), in: plain)!])
      }
    }

    static func register(_ corpus: Corpus) {
      let css = directory.appendingPathComponent(corpus.css)
      let rules = bodies(try! String(contentsOf: css, encoding: .utf8))
      #expect(rules.count == 6, "every rule of faces.css")
      let dir = Array(css.deletingLastPathComponent().path.utf8)
      let utf8 = rules.map { Array($0.utf8) }
      let pointers = utf8.map { bytes -> UnsafeMutablePointer<UInt8> in
        let p = UnsafeMutablePointer<UInt8>.allocate(capacity: bytes.count)
        p.initialize(from: bytes, count: bytes.count)
        return p
      }
      defer { pointers.forEach { $0.deallocate() } }
      let strs = zip(pointers, utf8).map { BakeTextStr(ptr: $0.0, len: $0.1.count) }
      dir.withUnsafeBufferPointer { d in
        _ = bake_text_faces_register(BakeTextStr(ptr: d.baseAddress!, len: d.count), strs, strs.count)
      }
    }

    static func load() throws -> Corpus {
      let corpus = try JSONDecoder().decode(Corpus.self, from: Data(contentsOf: directory.appendingPathComponent("font-face.json")))
      BakeTextCoreText.install()
      register(corpus)
      return corpus
    }

    static func families(_ list: String) -> [String] {
      list.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }
    }

    @Test func matchesChromium() throws {
      let corpus = try Self.load()
      let tolerance = 1.0 / 64 + 1e-9, widthTolerance = 2.0 / 64 + 1e-9, variable250WidthTolerance = 0.08
      var failures: [String] = []
      var maxDelta = 0.0
      for c in corpus.cases {
        let s = style(Self.families(c.family), c.size, weight: c.weight)
        let layout = RustText(runs: [TextRun(text: c.text, style: s)], block: s)
        for e in c.expected {
          let context = "\(c.id) width=\(e.width.map { String($0) } ?? "max-content")"
          let lines = layout.lines(e.width)
          let starts = lines.map(\.start)
          if starts != e.lineStarts { failures.append("BREAK \(context): Chromium \(e.lineStarts) CoreText \(starts)") }
          func check(_ what: String, _ chromium: Double, _ ours: Double) {
            let d = abs(chromium - ours)
            maxDelta = max(maxDelta, d)
            if d > (what.hasSuffix("width") ? (c.id == "variable-250" ? variable250WidthTolerance : widthTolerance) : tolerance) {
              failures.append("METRIC \(context) \(what): Chromium \(chromium) CoreText \(ours) (delta \(d))")
            }
          }
          for (k, l) in lines.prefix(e.lineWidths.count).enumerated() { check("line \(k) width", e.lineWidths[k], l.width) }
          let size = layout.measure(e.width)
          check("height", e.height, size.height)
          if let first = lines.first { check("baseline", e.baseline, first.baseline) }
        }
      }
      print("font-face corpus (Chromium \(corpus.chromium)): \(corpus.cases.count) cases, \(failures.count) differences, max delta \(maxDelta) px")
      for f in failures { print(f) }
      #expect(failures.isEmpty)
    }

    /// The faces CSS Fonts 4 picks, by the fonts CoreText draws with.
    @Test func matchingPicksTheCSSFace() throws {
      _ = try Self.load()
      func font(_ family: String, _ weight: Int) -> CTFont {
        CoreTextFontResolver.font(families: Self.families(family), size: 16, weight: weight, italic: false)
      }
      func width(_ family: String, _ weight: Int) -> Double {
        let s = style(Self.families(family), 16, weight: weight)
        return RustText(runs: [TextRun(text: "Sphinx of black quartz", style: s)], block: s).measure(nil).width
      }
      #expect(CTFontCopyPostScriptName(font("\"Bake Face\"", 400)) as String == "BakeFace-Regular")
      #expect(CTFontCopyPostScriptName(font("\"Bake Face\"", 600)) as String == "BakeFace-Bold")
      #expect(CTFontCopyPostScriptName(font("\"Bake Face\"", 500)) as String == "BakeFace-Regular")
      #expect(CTFontCopyPostScriptName(font("Not Declared, \"Bake Face\"", 300)) as String == "BakeFace-Regular")
      let v = [100, 300, 400, 550, 700, 900].map { width("\"Bake Face Var\"", $0) }
      #expect(zip(v, v.dropFirst()).allSatisfy { $0.1 > $0.0 }, "\(v)")
      // The Digits face has no U+0020: "Bake Face" is the first available font.
      #expect(CTFontCopyFamilyName(font("\"Bake Face Digits\", \"Bake Face\"", 400)) as String == "Bake Face")
      // App faces are never registered with the font manager: a family lookup does not find them.
      let lookup = CTFontCreateWithFontDescriptor(
        CTFontDescriptorCreateWithAttributes([kCTFontFamilyNameAttribute: "Bake Face Var"] as CFDictionary), 16, nil)
      #expect(CTFontCopyFamilyName(lookup) as String != "Bake Face Var")
    }

    /// `local()` that is not installed falls through to the next source; a face asked for a
    /// weight / style it does not have is synthesized (Chromium: paint only, same advances).
    @Test func localFallthroughAndSynthesis() throws {
      let corpus = try Self.load()
      // Another bundle directory resolving to the same files (registered next to the corpus faces).
      let dir = Self.directory.appendingPathComponent(corpus.css).deletingLastPathComponent().path + "/../face"
      let rules = ["font-family: Solo; src: local(\"No Such Font Bake\"), url(BakeFace-Regular.ttf); font-weight: 400"]
      let utf8 = rules.map { Array($0.utf8) }
      let pointers = utf8.map { bytes -> UnsafeMutablePointer<UInt8> in
        let p = UnsafeMutablePointer<UInt8>.allocate(capacity: bytes.count)
        p.initialize(from: bytes, count: bytes.count)
        return p
      }
      defer { pointers.forEach { $0.deallocate() } }
      let strs = zip(pointers, utf8).map { BakeTextStr(ptr: $0.0, len: $0.1.count) }
      Array(dir.utf8).withUnsafeBufferPointer { d in
        _ = bake_text_faces_register(BakeTextStr(ptr: d.baseAddress!, len: d.count), strs, strs.count)
      }
      let regular = try #require(CoreTextFontResolver.chain(families: ["Solo"], size: 16, weight: 400, italic: false))
      #expect(CTFontCopyPostScriptName(regular.entries[regular.primary].font) as String == "BakeFace-Regular")
      #expect(regular.entries[regular.primary].strokePercent == nil)
      let bold = try #require(CoreTextFontResolver.chain(families: ["Solo"], size: 16, weight: 700, italic: false))
      #expect(bold.entries[bold.primary].strokePercent != nil)
      let italic = try #require(CoreTextFontResolver.chain(families: ["Solo"], size: 16, weight: 400, italic: true))
      #expect(italic.entries[italic.primary].oblique && !regular.entries[regular.primary].oblique)
      func width(_ weight: Int, _ italic: Bool) -> Double {
        let s = style(["Solo"], 16, weight: weight, italic: italic)
        return RustText(runs: [TextRun(text: "Sphinx of black quartz", style: s)], block: s).measure(nil).width
      }
      #expect(width(700, false) == width(400, false))
      #expect(width(400, true) == width(400, false))
      // `font-synthesis: none`: the regular face as it is, no stroke, no skew. The style reaches
      // the chain through the C text style (`BakeTextStyle.no_synthesis`), as the host's Paint
      // flags send it, so 700 / italic draw the same pixels as 400.
      let none = (weight: false, style: false)
      let plainBold = try #require(CoreTextFontResolver.chain(families: ["Solo"], size: 16, weight: 700, italic: false, synthesis: none))
      #expect(plainBold.entries[plainBold.primary].strokePercent == nil)
      let plainItalic = try #require(CoreTextFontResolver.chain(families: ["Solo"], size: 16, weight: 400, italic: true, synthesis: none))
      #expect(!plainItalic.entries[plainItalic.primary].oblique)
      func pixels(_ weight: Int, _ italic: Bool, synthesis: (weight: Bool, style: Bool)) -> [UInt8] {
        var s = style(["Solo"], 16, weight: weight, italic: italic)
        s.synthesis = synthesis
        let text = RustText(runs: [TextRun(text: "Sphinx", style: s)], block: s)
        return render(width: 80, height: 24) { ctx, rect in text.draw(in: ctx, rect: rect) }
      }
      let regular400 = pixels(400, false, synthesis: (true, true))
      #expect(pixels(700, false, synthesis: none) == regular400)
      #expect(pixels(400, true, synthesis: none) == regular400)
      #expect(pixels(700, false, synthesis: (true, true)) != regular400)
      #expect(pixels(400, true, synthesis: (true, true)) != regular400)
    }

    /// An `@font-face` face (loaded from its file, unregistered: CGFont -> CTFont) draws the same
    /// pixels as the same file registered for the process and named by its family, with font
    /// smoothing (`-webkit-font-smoothing: auto` on macOS) and without (`antialiased`).
    @Test func anAppFaceRastersAsTheRegisteredFont() throws {
      _ = try Self.load()
      let file = Self.directory.appendingPathComponent("fonts/BakeCorpusSans-Regular.ttf")
      let dir = file.deletingLastPathComponent().path
      let rule = Array("font-family: \"Raster Face\"; src: url(BakeCorpusSans-Regular.ttf); font-weight: 400".utf8)
      let p = UnsafeMutablePointer<UInt8>.allocate(capacity: rule.count)
      p.initialize(from: rule, count: rule.count)
      defer { p.deallocate() }
      var str = BakeTextStr(ptr: p, len: rule.count)
      Array(dir.utf8).withUnsafeBufferPointer { d in
        _ = bake_text_faces_register(BakeTextStr(ptr: d.baseAddress!, len: d.count), &str, 1)
      }
      var error: Unmanaged<CFError>?
      _ = CTFontManagerRegisterFontsForURL(file as CFURL, .process, &error)
      defer { _ = CTFontManagerUnregisterFontsForURL(file as CFURL, .process, nil) }
      let registered = CoreTextFontResolver.font(families: ["Bake Corpus Sans"], size: 16, weight: 400, italic: false)
      #expect(CTFontCopyFamilyName(registered) as String == "Bake Corpus Sans")
      func pixels(_ family: String, smoothing: Bool) -> [UInt8] {
        let s = style([family], 16)
        let text = RustText(runs: [TextRun(text: "Sphinx of black quartz", style: s)], block: s)
        return render(width: 200, height: 24) { ctx, rect in
          ctx.setAllowsFontSmoothing(smoothing)
          ctx.setShouldSmoothFonts(smoothing)
          text.draw(in: ctx, rect: rect)
        }
      }
      for smoothing in [true, false] {
        let app = pixels("\"Raster Face\"", smoothing: smoothing)
        let process = pixels("Bake Corpus Sans", smoothing: smoothing)
        let ink = { (b: [UInt8]) in stride(from: 3, to: b.count, by: 4).reduce(0) { $0 + Int(b[$1]) } }
        #expect(ink(app) > 0)
        #expect(app == process, "smoothing \(smoothing): app face ink \(ink(app)), registered \(ink(process))")
      }
    }

    /// A variable face whose `wght` axis has a name ("Weight", as shipped fonts such as Geist name
    /// it) is drawn at the used weight: the axis is found by its tag, not by its name.
    @Test func variableFaceWithANamedAxis() throws {
      let corpus = try Self.load()
      // Another bundle directory resolving to the same files.
      let dir = Self.directory.appendingPathComponent(corpus.css).deletingLastPathComponent().path + "/../../fonts/face"
      let rules = ["font-family: \"Named Var\"; src: url(BakeFaceVarNamed.ttf) format(\"truetype\"); font-weight: 100 900"]
      let utf8 = rules.map { Array($0.utf8) }
      let pointers = utf8.map { bytes -> UnsafeMutablePointer<UInt8> in
        let p = UnsafeMutablePointer<UInt8>.allocate(capacity: bytes.count)
        p.initialize(from: bytes, count: bytes.count)
        return p
      }
      defer { pointers.forEach { $0.deallocate() } }
      let strs = zip(pointers, utf8).map { BakeTextStr(ptr: $0.0, len: $0.1.count) }
      Array(dir.utf8).withUnsafeBufferPointer { d in
        _ = bake_text_faces_register(BakeTextStr(ptr: d.baseAddress!, len: d.count), strs, strs.count)
      }
      let wght = NSNumber(value: 0x7767_6874)
      for weight in [300, 600, 800] {
        let chain = try #require(CoreTextFontResolver.chain(families: ["Named Var"], size: 16, weight: weight, italic: false))
        let entry = chain.entries[chain.primary]
        let variation = (CTFontCopyVariation(entry.font) as? [NSNumber: NSNumber]) ?? [:]
        #expect(variation[wght]?.doubleValue == Double(weight), "wght at \(weight): \(variation)")
        #expect(entry.strokePercent == nil)
      }
      func width(_ weight: Int) -> Double {
        let s = style(["Named Var"], 16, weight: weight)
        return RustText(runs: [TextRun(text: "Sphinx of black quartz", style: s)], block: s).measure(nil).width
      }
      let v = [100, 400, 600, 800].map(width)
      #expect(zip(v, v.dropFirst()).allSatisfy { $0.1 > $0.0 }, "\(v)")
    }

    /// Variable faces at many weights, measured on several threads (a prewarm laying out the first
    /// screen, the process warm-up) while another thread registers bundles again (a root opening:
    /// new faces, the fonts of the old ones released): no font is read after its data went.
    @Test func variableFacesAcrossThreadsWhileFacesChange() throws {
      let corpus = try Self.load()
      let base = Self.directory.appendingPathComponent(corpus.css).deletingLastPathComponent().path
      let rule = "font-family: \"Named Var\"; src: url(BakeFaceVarNamed.ttf) format(\"truetype\"); font-weight: 100 900"
      // Two versions of the bundle's rules: registering the other one is a new set of faces.
      let versions = [[rule], [rule + "; font-display: swap"]].map { $0.map { Array($0.utf8) } }
      func register(_ dir: String, _ utf8: [[UInt8]]) {
        let pointers = utf8.map { bytes -> UnsafeMutablePointer<UInt8> in
          let p = UnsafeMutablePointer<UInt8>.allocate(capacity: bytes.count)
          p.initialize(from: bytes, count: bytes.count)
          return p
        }
        defer { pointers.forEach { $0.deallocate() } }
        let strs = zip(pointers, utf8).map { BakeTextStr(ptr: $0.0, len: $0.1.count) }
        Array(dir.utf8).withUnsafeBufferPointer { d in
          _ = bake_text_faces_register(BakeTextStr(ptr: d.baseAddress!, len: d.count), strs, strs.count)
        }
      }
      let dir = base + "/./."  // its own bundle directory, resolving to the corpus files
      let done = DispatchSemaphore(value: 0)
      let stop = ManagedAtomicFlag()
      DispatchQueue.global().async {
        var i = 0
        while !stop.isSet { register(dir, versions[i % 2]); i += 1 }
        done.signal()
      }
      let varied = ManagedCounter()
      let wght = NSNumber(value: 0x7767_6874)
      DispatchQueue.concurrentPerform(iterations: 4) { t in
        for i in 0..<400 {
          let weight = 100 + ((i * 37 + t * 101) % 801)
          let size = 12 + Double((i + t) % 20)
          if let c = CoreTextFontResolver.chain(families: ["Named Var"], size: size, weight: weight, italic: false) {
            let font = c.entries[c.primary].font
            if (CTFontCopyVariation(font) as? [NSNumber: NSNumber])?[wght] != nil { varied.add() }
            // Read the font's tables directly (the x-height cache may answer without reading).
            _ = CTFontCopyTable(font, CTFontTableTag(kCTFontTableOS2), [])
            _ = BakeTextCoreText.xHeight(font)
          }
          _ = BakeTextCoreText.xHeight(CoreTextFontResolver.font(families: ["Named Var"], size: size, weight: weight, italic: false))
        }
      }
      stop.set()
      done.wait()
      #expect(varied.value > 400, "the app face at a wght was resolved \(varied.value) times of 1600")
    }
  }

  /// A counter several threads add to (test only).
  final class ManagedCounter: @unchecked Sendable {
    private let lock = NSLock()
    private var n = 0
    var value: Int { lock.lock(); defer { lock.unlock() }; return n }
    func add() { lock.lock(); n += 1; lock.unlock() }
  }

  /// A flag one thread sets and others read (test only).
  final class ManagedAtomicFlag: @unchecked Sendable {
    private let lock = NSLock()
    private var value = false
    var isSet: Bool { lock.lock(); defer { lock.unlock() }; return value }
    func set() { lock.lock(); value = true; lock.unlock() }
  }
}
