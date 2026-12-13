import CoreFoundation
import Foundation
@_spi(Testing) @testable import BakeTextCoreText
import Testing
import os

/// A line break tokenizer is used again for the next text. The breaks of each text are the ones a
/// tokenizer made for that text alone finds, whatever text came before it, however many threads
/// ask at once, and after a call that stopped at a full output.
@Suite struct LineBreakTests {
  static let texts = [
    "Bitcoin", "BTC", "$67,123.45", "+2.34%", "a", " ", "x y",
    "Hello, world! A longer sentence with several words, hyphen-ated ones and https://example.com/a/b?c=d.",
    "日本語のテキストと English が混ざった文章です。", "ภาษาไทยไม่มีช่องว่างระหว่างคำ", "한국어 문장도 줄바꿈 기회가 있습니다",
    "emoji 👨‍👩‍👧‍👦 family 🇰🇷 flags", "tab\tseparated\nnew line", "soft\u{00AD}hyphen non\u{00A0}breaking zero\u{200B}width",
    "(parentheses) [brackets] “quotes” 1,000.50 3/4 a-b–c—d", "العربية مع English mixed",
    "word " + String(repeating: "longword", count: 40), String(repeating: "あ", count: 300),
  ]

  /// The breaks a tokenizer made for `text` finds (what `lineBreaks` did for every call before).
  static func fresh(_ text: [UInt16]) -> [Int] {
    let locale = CFLocaleCreate(nil, CFLocaleIdentifier("en_US@lb=normal" as CFString))
    var out: [Int] = []
    text.withUnsafeBufferPointer { t in
      guard let string = CFStringCreateWithCharactersNoCopy(nil, t.baseAddress, t.count, kCFAllocatorNull) else { return }
      let tokenizer: CFStringTokenizer = CFStringTokenizerCreate(nil, string, CFRange(location: 0, length: t.count),
                                                                 kCFStringTokenizerUnitLineBreak, locale)
      while CFStringTokenizerAdvanceToNextToken(tokenizer) != [] {
        let r = CFStringTokenizerGetCurrentTokenRange(tokenizer)
        if r.location > 0 && r.location < t.count { out.append(r.location) }
      }
    }
    return out
  }

  static func breaks(_ text: [UInt16], capacity: Int? = nil) -> [Int] {
    var out = [Int](repeating: -1, count: capacity ?? text.count + 1)
    let n = text.withUnsafeBufferPointer { t in
      out.withUnsafeMutableBufferPointer { BakeTextCoreText.lineBreaks(t.baseAddress, t.count, $0.baseAddress!, $0.count) }
    }
    return Array(out.prefix(n))
  }

  @Test func aTokenizerUsedAgainFindsTheBreaksOfANewOne() {
    #expect(Self.texts.contains { Self.fresh(Array($0.utf16)).count > 3 })
    for order in [Self.texts, Self.texts.reversed(), Self.texts] {
      for text in order {
        let units = Array(text.utf16)
        #expect(Self.breaks(units) == Self.fresh(units), "\(text)")
      }
    }
  }

  @Test func aFullOutputLeavesNothingForTheNextText() {
    let long = Array(Self.texts[7].utf16), short = Array("x y".utf16)
    let all = Self.fresh(long)
    #expect(all.count > 4)
    #expect(Self.breaks(long, capacity: 2) == Array(all.prefix(2)))
    #expect(Self.breaks(short) == Self.fresh(short))
    #expect(Self.breaks(long) == all)
    #expect(Self.breaks([]) == [])
  }

  @Test func threadsThatAskAtOnceGetTheirOwnBreaks() {
    let units = Self.texts.map { Array($0.utf16) }
    let expected = units.map(Self.fresh)
    let wrong = OSAllocatedUnfairLock(initialState: 0)
    DispatchQueue.concurrentPerform(iterations: 16) { worker in
      for round in 0..<300 {
        let i = (worker * 7 + round) % units.count
        if Self.breaks(units[i]) != expected[i] { wrong.withLock { $0 += 1 } }
      }
    }
    #expect(wrong.withLock { $0 } == 0)
  }
}
