#if DEBUG && canImport(Network)
@testable import BakeNativeKit
import Foundation
import XCTest

/// The dev control protocol (v1) as the iOS host reads and writes it.
final class DevProtocolTests: XCTestCase {
  private func headerLength(_ bytes: Data) -> Int {
    (Int(bytes[0]) << 24) | (Int(bytes[1]) << 16) | (Int(bytes[2]) << 8) | Int(bytes[3])
  }

  func testAFrameIsALengthAHeaderAndItsPayload() throws {
    let bytes = BakeDevProtocol.encode(["type": "css", "seq": 7, "key": "app.css"], payload: Data("a{}".utf8))
    let headerLen = headerLength(bytes)
    XCTAssertEqual(bytes.count, 4 + headerLen + 3)
    XCTAssertEqual(String(data: bytes.suffix(3), encoding: .utf8), "a{}")

    var buffer = bytes
    let taken = try BakeDevProtocol.takeFrame(from: &buffer)
    let frame = try XCTUnwrap(taken)
    XCTAssertEqual(frame.header["len"] as? Int, 3)
    XCTAssertTrue(buffer.isEmpty)
    let css = try BakeDevProtocol.parse(header: frame.header, payload: frame.payload)
    XCTAssertEqual(css, .css(seq: 7, key: "app.css", css: "a{}"))
  }

  func testAHostFrameHasNoPayload() throws {
    var buffer = BakeDevProtocol.hello(build: 3)
    let taken = try BakeDevProtocol.takeFrame(from: &buffer)
    let hello = try XCTUnwrap(taken)
    XCTAssertNil(hello.header["len"])
    XCTAssertTrue(hello.payload.isEmpty)
    XCTAssertEqual(hello.header["type"] as? String, "hello")
    XCTAssertEqual(hello.header["platform"] as? String, "ios")
    XCTAssertEqual(hello.header["protocol"] as? Int, 1)
    XCTAssertEqual(hello.header["build"] as? Int, 3)
  }

  func testAFrameIsTakenOnlyOnceItIsAllThere() throws {
    let first = BakeDevProtocol.encode(["type": "js", "seq": 1, "modules": ["src/App.tsx"]], payload: Data([9, 8, 7]))
    let second = BakeDevProtocol.encode(["type": "restart", "seq": 2])
    var buffer = Data()
    var frames: [BakeDevFrame] = []
    for byte in first + second {
      buffer.append(byte)
      while let (header, payload) = try BakeDevProtocol.takeFrame(from: &buffer) {
        frames.append(try BakeDevProtocol.parse(header: header, payload: payload))
      }
    }
    XCTAssertEqual(frames, [
      .js(seq: 1, modules: ["src/App.tsx"], bytes: Data([9, 8, 7])),
      .restart(seq: 2),
    ])
    XCTAssertTrue(buffer.isEmpty)
  }

  func testBytesThatAreNotTheProtocolAreRefused() {
    for bytes in [
      Data([0, 0, 0, 0, 1]),
      Data([0x7f, 0, 0, 0]),
      Data([0, 0, 0, 2]) + Data("no".utf8),
      BakeDevProtocol.encode(["type": "css", "len": -1]),
    ] {
      var buffer = bytes
      XCTAssertThrowsError(try BakeDevProtocol.takeFrame(from: &buffer))
    }
  }

  func testServerFramesAreParsedAndOthersRefused() throws {
    let reload = try BakeDevProtocol.parse(
      header: ["type": "reload", "seq": 2, "build": 5, "dir": "/tmp/dev/5", "len": 0],
      payload: Data()
    )
    XCTAssertEqual(reload, .reload(seq: 2, build: 5, dir: "/tmp/dev/5"))
    let last = try BakeDevProtocol.parse(header: ["type": "restart", "seq": 4_294_967_295], payload: Data())
    XCTAssertEqual(last, .restart(seq: .max))

    let refused: [[String: Any]] = [
      ["seq": 1],
      ["type": "later", "seq": 1],
      ["type": "js"],
      ["type": "js", "seq": -1],
      ["type": "js", "seq": 1.5],
      ["type": "css", "seq": 1],
      ["type": "reload", "seq": 1, "dir": "/x"],
    ]
    for header in refused {
      XCTAssertThrowsError(try BakeDevProtocol.parse(header: header, payload: Data()))
    }
    XCTAssertThrowsError(
      try BakeDevProtocol.parse(header: ["type": "css", "seq": 1, "key": "app.css"], payload: Data([0xC3, 0x28]))
    )
  }

  func testAPatchThatAsksForAReloadSaysSo() throws {
    func header(_ frame: Data) throws -> [String: Any] {
      var buffer = frame
      let taken = try BakeDevProtocol.takeFrame(from: &buffer)
      return try XCTUnwrap(taken).header
    }
    let reload = try header(BakeDevProtocol.jsError(seq: 1, message: "Error: __BAKE_HMR_RELOAD__: src/App.tsx invalidated"))
    XCTAssertEqual(reload["needsReload"] as? Bool, true)
    let thrown = try header(BakeDevProtocol.jsError(seq: 2, message: "TypeError: x is not a function"))
    XCTAssertEqual(thrown["needsReload"] as? Bool, false)
    XCTAssertEqual(thrown["message"] as? String, "TypeError: x is not a function")
    XCTAssertEqual(thrown["type"] as? String, "error")
    XCTAssertEqual(thrown["seq"] as? Int, 2)
  }

  func testAnAddressIsAHostAndAPort() {
    XCTAssertEqual(BakeDevProtocol.parseAddress(" tcp://127.0.0.1:8099/ ")?.host, "127.0.0.1")
    XCTAssertEqual(BakeDevProtocol.parseAddress(" tcp://127.0.0.1:8099/ ")?.port, 8099)
    XCTAssertEqual(BakeDevProtocol.parseAddress("[::1]:80")?.host, "::1")
    XCTAssertNil(BakeDevProtocol.parseAddress("localhost"))
    XCTAssertNil(BakeDevProtocol.parseAddress("localhost:0"))
    XCTAssertNil(BakeDevProtocol.parseAddress(":8099"))
  }
}
#endif
