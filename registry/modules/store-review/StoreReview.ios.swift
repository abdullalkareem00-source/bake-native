// StoreReview on iOS: StoreKit's AppStore.requestReview(in:) in the app's active window scene.
// Spec: StoreReview.native.ts next to this file; bake build generates StoreReviewSpec. Copied into
// the app by `bake add store-review` (registry/modules/store-review); the app owns it.
//
// The OS shows the prompt at most three times in 365 days per app, never in TestFlight builds, and
// always (without submitting) in development builds. The async members are `@MainActor`: the
// generated glue calls them from a background task and Swift runs them on main.
#if canImport(UIKit)
#if canImport(BakeNativeApple)
import BakeNativeApple
#elseif canImport(BakeNativeKit)
import BakeNativeKit
#endif
import StoreKit
import UIKit

/// `native.StoreReview.isAvailable()`, `.requestReview()`.
public final class StoreReviewModule: StoreReviewSpec {
  /// Asks StoreKit for the prompt; false when there is no scene to show it in (tests replace it).
  public struct Requester: Sendable {
    public var request: @MainActor () -> Bool
    public init(request: @escaping @MainActor () -> Bool) { self.request = request }

    /// The foreground active window scene (else any foreground one): AppStore.requestReview(in:).
    public static let system = Requester(request: {
      let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
      guard let scene = scenes.first(where: { $0.activationState == .foregroundActive })
        ?? scenes.first(where: { $0.activationState == .foregroundInactive }) else { return false }
      AppStore.requestReview(in: scene)
      return true
    })
  }

  private let requester: Requester
  public init(requester: Requester = .system) { self.requester = requester }

  @MainActor public func isAvailable() async throws -> Bool { true }

  @MainActor public func requestReview() async throws {
    if !requester.request() {
      throw BakeNativeModuleError(code: "E_UNAVAILABLE", "no window scene is in the foreground to show the rating prompt in")
    }
  }
}
#endif
