import XCTest
@testable import BakeNativeKit

final class SwiftUIAccessibilityTests: XCTestCase {
  func testSheetLabelGroupsItsControlsWhileButtonLabelsDescribeOneControl() {
    let field = SUINode(id: 2, kind: "textfield", props: ["placeholder": .string("Display name")])
    let done = SUINode(id: 3, kind: "button", children: [SUINode(id: 4, kind: "text", text: "Done")])
    let content = SUINode(id: 1, kind: "vstack", children: [field, done])
    XCTAssertTrue(content.groupsAccessibilityChildren)
    XCTAssertFalse(field.groupsAccessibilityChildren)
    XCTAssertFalse(done.groupsAccessibilityChildren)
  }
}
