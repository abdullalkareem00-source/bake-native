import XCTest
#if canImport(BakeNativeKit)
import BakeNativeKit
#elseif canImport(BakeNativeAppKit)
import BakeNativeAppKit
#endif

/// Members run without a JS runtime through `invoke` / `invokeAsync`, with the conversions and
/// errors JS gets.
final class __NAME__Tests: XCTestCase {
  func testHello() throws {
    XCTAssertEqual(try __NAME__Module().invoke("hello", ["Ada"]) as? String, "Hello, Ada")
  }

  func testWrongArgumentType() {
    XCTAssertThrowsError(try __NAME__Module().invoke("hello", [42.0])) { error in
      XCTAssertEqual((error as? BakeNativeModuleError)?.code, "E_ARGUMENT")
    }
  }

  func testLater() async throws {
    let value = try await __NAME__Module().invokeAsync("later", [5.0, "done"])
    XCTAssertEqual(value as? String, "done")
  }
}
