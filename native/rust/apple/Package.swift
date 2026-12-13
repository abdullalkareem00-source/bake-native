// swift-tools-version: 6.0
import Foundation
import PackageDescription

// The Apple text backend of the BakeNative Rust core: CoreText behind the bake-text C ABI.
//
//   BakeTextCoreText     registers CoreText callbacks (font resolution, metrics, paragraph shaping,
//                       CFStringTokenizer line breaks, drawing) with bake_text_install_callbacks.
//                       The host links the Rust static library that implements bake_text_*.
//
// Tests link libbake_text_apple.a from $BAKE_TEXT_LIB_DIR; ./test.sh builds it and runs them.
let rustLib = ProcessInfo.processInfo.environment["BAKE_TEXT_LIB_DIR"]

let package = Package(
  name: "BakeTextApple",
  platforms: [.macOS("14.0"), .iOS("16.0")],
  products: [
    .library(name: "BakeTextCoreText", targets: ["BakeTextCoreText"]),
  ],
  targets: [
    .target(name: "CBakeText"),
    .target(name: "BakeTextCoreText", dependencies: ["CBakeText"]),
    .testTarget(
      name: "BakeTextAppleTests",
      dependencies: ["BakeTextCoreText"],
      linkerSettings: [.linkedLibrary("bake_text_apple")] + (rustLib.map { [.unsafeFlags(["-L", $0])] } ?? [])
    ),
  ]
)
