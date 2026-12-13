// Tests for StoreReview.ios.swift / StoreReview.mac.swift: the members as JS calls them
// (invokeAsync), with a fake requester.
import XCTest
#if canImport(BakeNativeApple)
import BakeNativeApple
#elseif canImport(BakeNativeKit)
import BakeNativeKit
#elseif canImport(BakeNativeAppKit)
import BakeNativeAppKit
#endif
@testable import BakeNativeAppModules

final class StoreReviewTests: XCTestCase {
  @MainActor final class Count { var n = 0 }

  func testRequestReviewAsksStoreKitOnce() async throws {
    let count = await MainActor.run { Count() }
    let m = StoreReviewModule(requester: .init(request: { count.n += 1; return true }))
    let available = try await m.invokeAsync("isAvailable") as? Bool
    XCTAssertEqual(available, true)
    _ = try await m.invokeAsync("requestReview")
    let n = await count.n
    XCTAssertEqual(n, 1)
  }

  func testWithoutAWindowItIsUnavailable() async {
    let m = StoreReviewModule(requester: .init(request: { false }))
    do {
      _ = try await m.invokeAsync("requestReview")
      XCTFail("requestReview resolved without a window")
    } catch {
      XCTAssertEqual((error as? BakeNativeModuleError)?.code, "E_UNAVAILABLE")
    }
  }
}
