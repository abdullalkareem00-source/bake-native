import CoreText
import SwiftUI
import UIKit

/// The host app's font: Geist and Geist Mono, the same files its Octane examples bundle
/// (packages/core/fonts, copied into the app by project.yml). `install()` registers them for
/// this process with CoreText and makes the UIKit chrome use them: navigation bars, bar buttons,
/// the catalog's rows and headers, the launch HUD and the natively written Starter screens.
/// The Octane screens get Geist from their own bundles (build-octane.sh: `bake build --style`).
@MainActor
enum AppFont {
  /// The variable files (weights 100-900) in the app bundle.
  private static let files = ["Geist-Variable", "GeistMono-Variable"]
  private(set) static var installed = false

  /// Registers the fonts and sets the UIKit appearance. Once, before the first window.
  static func install() {
    guard !installed else { return }
    for file in files {
      guard let url = Bundle.main.url(forResource: file, withExtension: "ttf") else {
        print("AppFont: \(file).ttf is not in the app bundle, falling back to system font")
        return
      }
      var error: Unmanaged<CFError>?
      if !CTFontManagerRegisterFontsForURL(url as CFURL, .process, &error) {
        print("AppFont: \(file).ttf not registered: \(String(describing: error?.takeRetainedValue()))")
        return
      }
    }
    installed = true
    StarterContent.font = { font($0, $1) }

    let bar = UINavigationBar.appearance()
    bar.titleTextAttributes = [.font: font(17, .semibold, scaledAs: .headline)]
    bar.largeTitleTextAttributes = [.font: font(34, .bold, scaledAs: .largeTitle)]
    let item = UIBarButtonItem.appearance()
    for state: UIControl.State in [.normal, .highlighted, .disabled] {
      item.setTitleTextAttributes([.font: font(17, .regular, scaledAs: .body)], for: state)
    }
    UISegmentedControl.appearance().setTitleTextAttributes([.font: font(13, .medium)], for: .normal)
  }

  /// Geist at `size` and `weight` (the system font until `install()` ran); with `scaledAs`, it
  /// follows Dynamic Type like that text style does.
  static func font(_ size: CGFloat, _ weight: UIFont.Weight = .regular, mono: Bool = false,
                   scaledAs style: UIFont.TextStyle? = nil) -> UIFont {
    let name = mono ? "GeistMono-Regular" : "Geist-Regular"
    guard installed, let base = UIFont(name: name, size: size) else {
      let system = mono ? UIFont.monospacedSystemFont(ofSize: size, weight: weight) : .systemFont(ofSize: size, weight: weight)
      return style.map { UIFontMetrics(forTextStyle: $0).scaledFont(for: system) } ?? system
    }
    // The variable face's weight axis at the CSS weight, so UIKit draws the same instance a
    // `font-weight` in the Octane screens selects.
    let wght = 0x7767_6874  // 'wght'
    let descriptor = base.fontDescriptor.addingAttributes([
      UIFontDescriptor.AttributeName(rawValue: kCTFontVariationAttribute as String): [wght: cssWeight(weight)],
      .traits: [UIFontDescriptor.TraitKey.weight: weight.rawValue],
    ])
    let font = UIFont(descriptor: descriptor, size: size)
    return style.map { UIFontMetrics(forTextStyle: $0).scaledFont(for: font) } ?? font
  }

  /// SwiftUI `Font` of ``font(_:_:mono:scaledAs:)``.
  static func swiftUI(_ size: CGFloat, _ weight: UIFont.Weight = .regular, mono: Bool = false) -> Font {
    Font(font(size, weight, mono: mono) as CTFont)
  }

  /// The CSS `font-weight` of a UIKit weight (ultraLight 100 ... black 900).
  static func cssWeight(_ weight: UIFont.Weight) -> CGFloat {
    let table: [(UIFont.Weight, CGFloat)] = [(.ultraLight, 100), (.thin, 200), (.light, 300), (.regular, 400),
                                             (.medium, 500), (.semibold, 600), (.bold, 700), (.heavy, 800), (.black, 900)]
    return table.min { abs($0.0.rawValue - weight.rawValue) < abs($1.0.rawValue - weight.rawValue) }!.1
  }
}
