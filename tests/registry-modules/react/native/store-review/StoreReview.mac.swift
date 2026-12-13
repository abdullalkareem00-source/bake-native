// StoreReview on macOS: StoreKit's AppStore.requestReview(in:) in the key (or main) window's view
// controller. Spec: StoreReview.native.ts next to this file; bake build generates StoreReviewSpec.
// Copied into the app by `bake add store-review` (registry/modules/store-review); the app owns it.
//
// The OS decides whether the prompt appears; outside the Mac App Store it does not.
#if os(macOS)
#if canImport(BakeNativeApple)
import BakeNativeApple
#elseif canImport(BakeNativeAppKit)
import BakeNativeAppKit
#endif
import AppKit
import StoreKit

/// `native.StoreReview.isAvailable()`, `.requestReview()`.
public final class StoreReviewModule: StoreReviewSpec {
  /// Asks StoreKit for the prompt; false when there is no window to show it in (tests replace it).
  public struct Requester: Sendable {
    public var request: @MainActor () -> Bool
    public init(request: @escaping @MainActor () -> Bool) { self.request = request }

    public static let system = Requester(request: {
      guard let controller = (NSApp.keyWindow ?? NSApp.mainWindow)?.contentViewController else { return false }
      AppStore.requestReview(in: controller)
      return true
    })
  }

  private let requester: Requester
  public init(requester: Requester = .system) { self.requester = requester }

  @MainActor public func isAvailable() async throws -> Bool { true }

  @MainActor public func requestReview() async throws {
    if !requester.request() {
      throw BakeNativeModuleError(code: "E_UNAVAILABLE", "no window is in front to show the rating prompt in")
    }
  }
}
#endif
