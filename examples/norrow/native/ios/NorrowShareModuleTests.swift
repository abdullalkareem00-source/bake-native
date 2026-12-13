import XCTest
import BakeNativeKit
@testable import Norrow

/// Members run without a JS runtime through `invoke` (the conversions and errors JS gets).
/// `share` presents UI: exercised in the package host app.
final class NorrowShareModuleTests: XCTestCase {
  func testAvailable() throws {
    XCTAssertEqual(try NorrowShareModule().invoke("available") as? Bool, true)
  }

  func testShareIsAsync() {
    XCTAssertThrowsError(try NorrowShareModule().invoke("share", ["hi", NSNull()]))
  }
}
