// Tests for AppInfo.swift: the members as JS reads them (invoke), without a runtime.
import XCTest
#if canImport(BakeNativeApple)
import BakeNativeApple
#elseif canImport(BakeNativeKit)
import BakeNativeKit
#elseif canImport(BakeNativeAppKit)
import BakeNativeAppKit
#endif
@testable import BakeNativeAppModules

final class AppInfoTests: XCTestCase {
  func testConstantsAreTheValuesAsJSReadsThem() throws {
    let m = AppInfoModule(values: .init(appVersion: "1.4.2", buildNumber: "17", bundleId: "com.example.app",
                                        deviceModel: "iPhone17,1", deviceName: "iPhone", osName: "iOS", osVersion: "18.2"))
    XCTAssertEqual(try m.invoke("appVersion") as? String, "1.4.2")
    XCTAssertEqual(try m.invoke("buildNumber") as? String, "17")
    XCTAssertEqual(try m.invoke("bundleId") as? String, "com.example.app")
    XCTAssertEqual(try m.invoke("deviceModel") as? String, "iPhone17,1")
    XCTAssertEqual(try m.invoke("deviceName") as? String, "iPhone")
    XCTAssertEqual(try m.invoke("osName") as? String, "iOS")
    XCTAssertEqual(try m.invoke("osVersion") as? String, "18.2")
  }

  func testMissingValuesAreNull() throws {
    let m = AppInfoModule(values: .init(appVersion: nil, buildNumber: nil, bundleId: nil, deviceModel: nil,
                                        deviceName: nil, osName: "macOS", osVersion: ""))
    XCTAssertTrue(try m.invoke("appVersion") is NSNull)
    XCTAssertTrue(try m.invoke("deviceName") is NSNull)
  }

  func testInfoPlistValues() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("AppInfoTests-\(UUID().uuidString).bundle")
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: dir) }
    let plist: [String: Any] = ["CFBundleIdentifier": "com.bakenative.tests.appinfo", "CFBundleShortVersionString": "2.5.0", "CFBundleVersion": "301"]
    try PropertyListSerialization.data(fromPropertyList: plist, format: .xml, options: 0).write(to: dir.appendingPathComponent("Info.plist"))
    let values = AppInfoModule.Values.current(bundle: try XCTUnwrap(Bundle(url: dir)), environment: [:])
    XCTAssertEqual(values.appVersion, "2.5.0")
    XCTAssertEqual(values.buildNumber, "301")
    XCTAssertEqual(values.bundleId, "com.bakenative.tests.appinfo")
    XCTAssertNotNil(values.deviceModel)
    XCTAssertFalse(values.osVersion.isEmpty)
    #if os(macOS)
    XCTAssertEqual(values.osName, "macOS")
    XCTAssertTrue(values.deviceModel?.contains(",") == true || values.deviceModel?.hasPrefix("Mac") == true, values.deviceModel ?? "nil")
    #endif
  }

  func testSimulatorModelAndGenericNames() {
    XCTAssertEqual(AppInfoModule.model(environment: ["SIMULATOR_MODEL_IDENTIFIER": "iPhone17,1"]), "iPhone17,1")
    XCTAssertEqual(AppInfoModule.genericName(model: "iPhone17,1"), "iPhone")
    XCTAssertEqual(AppInfoModule.genericName(model: "iPad16,3"), "iPad")
    XCTAssertNil(AppInfoModule.genericName(model: "Mac15,3"))
    XCTAssertEqual(AppInfoModule.version(major: 18, minor: 2, patch: 0), "18.2")
    XCTAssertEqual(AppInfoModule.version(major: 15, minor: 1, patch: 1), "15.1.1")
  }
}
