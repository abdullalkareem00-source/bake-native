// __NAME__ on iOS and macOS. Spec: __NAME__.native.ts next to this file; bake build generates
// __NAME__Spec and registers the module (.bake/native/<target>). Split into __NAME__.ios.swift and
// __NAME__.mac.swift when UIKit and AppKit differ.
//
// Threads: sync members run on the JS thread (queue UIKit / AppKit work on main, never wait for
// it); async members run on a background task, or on main when marked @MainActor.
import Foundation
#if canImport(BakeNativeKit)
import BakeNativeKit
#elseif canImport(BakeNativeAppKit)
import BakeNativeAppKit
#endif

public final class __NAME__Module: __NAME__Spec {
  public init() {}

  public let version = "1.0"

  public func hello(name: String) -> String { "Hello, \(name)" }

  public func later(ms: Double, value: String) async throws -> String {
    try await Task.sleep(nanoseconds: UInt64(max(0, ms) * 1_000_000))
    return value
  }
}
