import Foundation
import BakeNativeKit
import UIKit

/// `native.NorrowShare` in Norrow (spec: native/modules/NorrowShare.native.ts): the system share
/// sheet. Norrow's own native module, shipped inside Norrow.xcframework (`bake package --target
/// ios`, which generates NorrowShareSpec); the host app does not register it.
///
///   await native.NorrowShare.share('Line Lamp · $96', 'https://norrow.example/p/12')  // true when shared
///   native.NorrowShare.available                                                    // true on iOS
public final class NorrowShareModule: NorrowShareSpec {
  public init() {}

  public var available: Bool { true }

  /// Presents UIActivityViewController over the top view controller.
  @MainActor public func share(text: String, url: String?) async throws -> Bool {
    var items: [Any] = [text]
    if let url, let link = URL(string: url) { items.append(link) }
    guard let top = Self.topViewController() else {
      throw BakeNativeModuleError(code: "E_NO_WINDOW", "no window to present the share sheet from")
    }
    let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
    // iPad: anchor the popover to the presenting view.
    sheet.popoverPresentationController?.sourceView = top.view
    sheet.popoverPresentationController?.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.maxY - 80, width: 1, height: 1)
    return try await withCheckedThrowingContinuation { (done: CheckedContinuation<Bool, Error>) in
      var settled = false  // UIKit can call the handler more than once: settle on the first
      sheet.completionWithItemsHandler = { _, completed, _, error in
        guard !settled else { return }
        settled = true
        if let error { done.resume(throwing: BakeNativeModuleError(code: "E_SHARE", error.localizedDescription)) } else { done.resume(returning: completed) }
      }
      top.present(sheet, animated: true)
    }
  }

  @MainActor static func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    var top = scenes.flatMap(\.windows).first(where: \.isKeyWindow)?.rootViewController
    while let presented = top?.presentedViewController { top = presented }
    return top
  }
}
