// node --test tools/check-swift-api.test.ts
// The Swift public API list (tools/check-swift-api.ts): what counts as public (explicit, public
// extensions, protocol requirements, enum cases, SPI), what does not (members of non-public types,
// local declarations, setter-only access), source that must not confuse it (braces in strings,
// interpolation, raw and multi-line strings, comments, every #if branch), and the repository's
// sources match the committed list.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { fileURLToPath } from 'node:url';
import { declarations, libraryTargets, publicSymbols } from './check-swift-api.ts';

const symbols = (src, module = 'M') => publicSymbols(module, [declarations(src)]).sort();

test('explicit public and open declarations, with their owners and argument labels', () => {
  const src = `
public final class Box {
  public init(size: CGSize, _ scale: CGFloat = 1) {}
  public static func clip(_ p: Paint, size: CGSize, scale: CGFloat) -> CGRect { .zero }
  open class func make() -> Box { Box(size: .zero) }
  public private(set) var count = 0
  public subscript(index: Int) -> Int { index }
  func helper() {}
  private var secret = 1
  public struct Inner { public let value: Int }
}
open class Base {}
public typealias Size = CGSize
public func free<T: Equatable>(_ a: T, b: inout T) {}
public static func == (a: Box, b: Box) -> Bool { true }
`;
  assert.deepEqual(
    symbols(src),
    [
      'M class Base',
      'M class Box',
      'M func Box.clip(_:size:scale:)',
      'M func Box.make()',
      'M func ==(a:b:)',
      'M func free(_:b:)',
      'M init Box.init(size:_:)',
      'M let Box.Inner.value',
      'M struct Box.Inner',
      'M subscript Box.subscript(index:)',
      'M typealias Size',
      'M var Box.count',
    ].sort(),
  );
});

test('public extensions, protocol requirements and enum cases are public by default', () => {
  const src = `
public protocol Module { var name: String { get }; func invoke(_ args: [Any]) throws -> Any }
public enum Style: String { case light, dark = "d", custom(Int); case bold }
enum Hidden { case a }
public extension Module { func describe() -> String { name } }
extension CGRect { public var center: CGPoint { .zero }; func local() {} }
`;
  assert.deepEqual(
    symbols(src),
    [
      'M case Style.bold',
      'M case Style.custom',
      'M case Style.dark',
      'M case Style.light',
      'M enum Style',
      'M var CGRect.center',
      'M func Module.describe()',
      'M func Module.invoke(_:)',
      'M protocol Module',
      'M var Module.name',
    ].sort(),
  );
});

test('members of a non-public type, and local declarations, are not public API', () => {
  const src = `
final class Internal { public func notAPI() {}; public struct AlsoNot {} }
extension Internal { public var stillNot: Int { 1 } }
public struct Visible {
  public func run() {
    struct Local { public var x = 1 }
    let closure = { public_like() }
  }
  public var computed: Int { let inner = 2; return inner }
}
`;
  assert.deepEqual(symbols(src), ['M func Visible.run()', 'M struct Visible', 'M var Visible.computed'].sort());
});

test('@_spi symbols are listed with their group', () => {
  const src = `
public final class Engine {
  @_spi(Testing) public static var hooks = 0
  @_spi(Testing) public func reset() {}
  public func run() {}
}
@_spi(Testing) public struct Probe { public var x = 1 }
`;
  assert.deepEqual(
    symbols(src),
    [
      'M class Engine',
      'M func Engine.reset() spi(Testing)',
      'M func Engine.run()',
      'M struct Probe spi(Testing)',
      'M var Engine.hooks spi(Testing)',
      'M var Probe.x spi(Testing)',
    ].sort(),
  );
});

test('braces in strings, interpolation, raw and multi-line strings and comments do not confuse it', () => {
  const q = '"""';
  const src = `
public struct S {
  let a = "{ not a scope"
  let b = "value: \\(items.map { "}" + $0 }.joined())"
  let c = #"raw { "quoted" } \\(not) \\#(real)"#
  let d = ${q}
    multi { line "with" quotes }
    ${q}
  // public func commented() {
  /* public func blockComment() { /* nested */ } */
  public func after() {}
}
public func top() {}
`;
  assert.deepEqual(symbols(src), ['M func S.after()', 'M func top()', 'M struct S'].sort());
});

test('every #if branch counts, and branches that each open a scope stay balanced', () => {
  const src = `
#if canImport(UIKit)
import UIKit
public final class HostView: UIView {
#else
import AppKit
public final class HostView: NSView {
#endif
  public func load() {}
}
#if os(iOS)
public func iosOnly() {}
#elseif os(macOS)
public func macOnly() {}
#endif
public func after() {}
`;
  assert.deepEqual(
    symbols(src),
    ['M class HostView', 'M func HostView.load()', 'M func after()', 'M func iosOnly()', 'M func macOnly()'].sort(),
  );
});

test('Package.swift library targets: no test, executable or binary targets', () => {
  const manifest = `
  targets: [
    .binaryTarget(name: "hermesvm", path: "a.xcframework"),
    .target(name: "CBakeNativeRust", path: "native/rust/apple/Sources/CBakeNativeRust"),
    .target(
      name: "BakeNativeApple",
      dependencies: ["CBakeNativeRust"],
      path: "native/apple",
      swiftSettings: [.unsafeFlags(["-Osize"], .when(configuration: .release))]
    ),
    .target(name: "BakeNativeKit", dependencies: ["BakeNativeApple"], path: "native/uikit", swiftSettings: perfMonitor),
    .testTarget(name: "BakeNativeAppleTests", dependencies: ["BakeNativeApple"], path: "native/apple-tests"),
    .executableTarget(name: "Tool", path: "tools/devtool"),
  ]`;
  assert.deepEqual(
    libraryTargets(manifest).map((t) => `${t.name}=${t.path}`),
    [
      'CBakeNativeRust=native/rust/apple/Sources/CBakeNativeRust',
      'BakeNativeApple=native/apple',
      'BakeNativeKit=native/uikit',
    ],
  );
});

test('the repository sources match native/swift-public-api.txt', () => {
  const script = fileURLToPath(new URL('./check-swift-api.ts', import.meta.url));
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(
    readFileSync(fileURLToPath(new URL('../native/swift-public-api.txt', import.meta.url)), 'utf8'),
    /^# The Swift public API/,
  );
});
