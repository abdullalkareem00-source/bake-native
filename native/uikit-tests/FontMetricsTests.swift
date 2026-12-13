@testable import BakeNativeKit
import CoreText
import Foundation
import XCTest

/// The font metrics the UIKit host gives the core (`bake_host.font_metrics`) against Chromium.
/// Expected values are what Chromium 1255 on macOS reports for Bake Parity Sans
/// (tests/e2e/parity5/fonts/BakeParitySans-Regular.ttf), launched as parity5 launches it
/// (`--force-device-scale-factor=<scale>`, tests/e2e/parity5/web.ts): a span's content area split
/// at its baseline (a zero-size inline-block), and its block's height (`line-height: normal`).
final class FontMetricsTests: XCTestCase {
  static let fontURL = URL(fileURLWithPath: #filePath)
    .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    .appendingPathComponent("tests/e2e/parity5/fonts/BakeParitySans-Regular.ttf")

  private func parityFont(_ size: CGFloat) throws -> CTFont {
    let descs = try XCTUnwrap(CTFontManagerCreateFontDescriptorsFromURL(Self.fontURL as CFURL) as? [CTFontDescriptor])
    return CTFontCreateWithFontDescriptor(try XCTUnwrap(descs.first), size, nil)
  }

  /// Chromium: (scale, font size, ascent, descent, line-height: normal).
  static let chromium: [(Double, Float, Double, Double, Double)] = [
    (1, 12, 14, 3, 17), (1, 14, 16, 4, 20), (1, 15, 17, 4, 21), (1, 16, 19, 5, 24), (1, 20, 23, 6, 29),
    (2, 12, 14, 3.5, 17.5), (2, 14, 16, 4, 20), (2, 15, 17.5, 4.5, 22), (2, 16, 18.5, 4.5, 23), (2, 20, 23, 6, 29),
    (3, 12, 14, 3.3333, 17.3333), (3, 14, 16.3333, 4, 20.3333), (3, 15, 17.3333, 4.3333, 21.6667),
    (3, 16, 18.6667, 4.6667, 23.3333), (3, 20, 23.3333, 5.6667, 29),
  ]

  func testMetricsMatchChromium() throws {
    for (scale, size, a, d, n) in Self.chromium {
      let m = BakeTextMeasure.metrics(try parityFont(CGFloat(size)), scale: scale)
      XCTAssertEqual(m.ascent, a, accuracy: 0.001, "\(size)px @\(scale)x ascent")
      XCTAssertEqual(m.descent, d, accuracy: 0.001, "\(size)px @\(scale)x descent")
      XCTAssertEqual(m.normalLineHeight, n, accuracy: 0.001, "\(size)px @\(scale)x line-height: normal")
      // measure_text's line is the same line-height: normal.
      XCTAssertEqual(BakeTextMeasure.lineHeight(try parityFont(CGFloat(size)), scale: scale), m.normalLineHeight)
    }
  }

  /// Calibration: WebKit's iOS rule (ceil each metric) is not what Chromium reports, so the check
  /// above must reject it: 12px's descent ceils to 4, Chromium's is 3.
  func testCeiledMetricsAreRejected() throws {
    let descent = Double(CTFontGetDescent(try parityFont(12)))
    XCTAssertNotEqual(descent.rounded(.up), 3)
    XCTAssertEqual(BakeTextMeasure.metrics(try parityFont(12), scale: 1).descent, 3)
  }
}

#if canImport(UIKit)
import UIKit

/// The host's `font_metrics` callback reports the font `measure_text` lays text out in.
@MainActor
final class HostFontMetricsTests: XCTestCase {
  override func setUp() async throws {
    var error: Unmanaged<CFError>?
    _ = CTFontManagerRegisterFontsForURL(FontMetricsTests.fontURL as CFURL, .process, &error)
    BakeFontRegistry.setDefaultFamily("Bake Parity Sans")
  }

  override func tearDown() async throws {
    BakeFontRegistry.setDefaultFamily(nil)
  }

  func testHostReportsChromiumsMetricsForItsMeasureFont() throws {
    let host = BakeUIKitHost()
    let cb = host.makeHostCallbacks()
    let fontMetrics = try XCTUnwrap(cb.font_metrics, "the UIKit host reports no font metrics")
    for scale in [1.0, 3.0] {
      host.textScale = CGFloat(scale)
      for (s, size, a, d, n) in FontMetricsTests.chromium where s == scale {
        var asc: Float = 0, desc: Float = 0, line: Float = 0
        XCTAssertEqual(fontMetrics(cb.ctx, size, 400, &asc, &desc, &line), 1)
        XCTAssertEqual(Double(asc), a, accuracy: 0.001, "\(size)px @\(scale)x ascent")
        XCTAssertEqual(Double(desc), d, accuracy: 0.001, "\(size)px @\(scale)x descent")
        XCTAssertEqual(Double(line), n, accuracy: 0.001, "\(size)px @\(scale)x line-height: normal")
        // The line measure_text gives one line of text in the same font.
        var w: Float = 0, h: Float = 0
        cb.measure_text?(cb.ctx, nil, 0, size, 400, 0, .infinity, &w, &h)
        XCTAssertEqual(h, line, "\(size)px @\(scale)x measure_text line")
      }
    }
  }
}
#endif
