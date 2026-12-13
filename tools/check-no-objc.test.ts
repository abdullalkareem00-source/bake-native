// node --test tools/check-no-objc.test.ts
// No Objective-C (tools/check-no-objc.ts): each kind of use is found with its symbol, comments
// and closure APIs are not, Objective-C sources and CocoaPods files fail, the allow list is by file
// and symbol and must stay exact, and the repository itself passes.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'vitest';
import { fileURLToPath } from 'node:url';
import { ALLOWED, checkFiles, findObjC, isForbiddenFile } from './check-no-objc.ts';

const script = fileURLToPath(new URL('./check-no-objc.ts', import.meta.url));
// Built from parts so the repository scan does not see this file's fixtures as code (it scans
// only .swift, but keep the intent obvious).
const at = '@' + 'objc';
const sel = '#' + 'selector';
const uses = (text) => findObjC(text).map(({ line, kind, symbol }) => ({ line, kind, symbol }));

test('every kind of Objective-C use is found, with its symbol', () => {
  const swift = [
    `${at}(BakeNativeAppModules)`,
    `public final class BakeNativeAppModules: NSObject, BakeNativeModuleProvider {`,
    `  ${at} private func tapped(_ g: UITapGestureRecognizer) {}`,
    `  let tap = UITapGestureRecognizer(target: self, action: ${sel}(tapped(_:)))`,
    `  b.action = ${sel}(ClickTarget.fire)`,
    `  NSClassFromString("BakeNativeAppModules")`,
    `  let s = NSSelectorFromString("addCommitHandler:forPhase:")`,
    `  objc_setAssociatedObject(self, &k, v, .OBJC_ASSOCIATION_RETAIN)`,
    `import ObjectiveC`,
    `${at}Members final class Legacy {}`,
    `  ${at} @MainActor func fire(_ s: AnyObject) {}`,
  ].join('\n');
  assert.deepEqual(uses(swift), [
    { line: 1, kind: '@objc', symbol: 'BakeNativeAppModules' },
    { line: 2, kind: 'nsobject', symbol: 'BakeNativeAppModules' },
    { line: 3, kind: '@objc', symbol: 'tapped' },
    { line: 4, kind: '#selector', symbol: 'tapped' },
    { line: 5, kind: '#selector', symbol: 'ClickTarget.fire' },
    { line: 6, kind: 'lookup', symbol: 'BakeNativeAppModules' },
    { line: 7, kind: 'runtime', symbol: 'NSSelectorFromString' },
    { line: 8, kind: 'runtime', symbol: 'objc_setAssociatedObject' },
    { line: 9, kind: 'runtime', symbol: 'ObjectiveC' },
    { line: 10, kind: '@objc', symbol: 'Legacy' },
    { line: 11, kind: '@objc', symbol: 'fire' },
  ]);
});

test('comments, strings and closure APIs are not uses', () => {
  const swift = [
    `/// The generated class used to be ${at}(BakeNativeAppModules), found with NSClassFromString.`,
    `// b.addTarget(self, action: ${sel}(tapped(_:)))`,
    `/* ${at} func old() {}`,
    `   ${sel}(old) */`,
    `let url = "https://example.com//${at}"  // a string, then a comment: ${sel}(x)`,
    `b.addAction(UIAction { [weak self] _ in self?.tapped() }, for: .primaryActionTriggered)`,
    `observer = NotificationCenter.default.addObserver(forName: n, object: nil, queue: nil) { _ in }`,
    `nonisolated(unsafe) private var observer: NSObjectProtocol?`,
    `final class Feed: UIGestureRecognizer {}`,
  ].join('\n');
  assert.deepEqual(uses(swift), []);
});

test('Objective-C sources and CocoaPods files are refused by name', () => {
  for (const f of [
    'native/apple/Shim.m',
    'a/b/Bridge.mm',
    'examples/ios/Podfile',
    'Podfile.lock',
    'x/BakeNative.podspec',
  ]) {
    assert.equal(isForbiddenFile(f), true, f);
  }
  for (const f of ['native/apple/Root.swift', 'include/bake.h', 'docs/Podfiles.md', 'a.ts', 'b.mmd']) {
    assert.equal(isForbiddenFile(f), false, f);
  }
});

test('the allow list is by file and symbol, and an entry nothing matches is stale', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bake-no-objc-'));
  mkdirSync(join(dir, 'a'));
  writeFileSync(
    join(dir, 'a/T.swift'),
    `final class T: NSObject {\n  ${at} func fire(_ s: AnyObject) {}\n  ${at} func other() {}\n}\n`,
  );
  writeFileSync(join(dir, 'a/Shim.m'), '');
  const allowed = [
    { file: 'a/T.swift', kind: 'nsobject', symbol: 'T', why: 'test' },
    { file: 'a/T.swift', kind: '@objc', symbol: 'fire', why: 'test' },
    { file: 'a/Gone.swift', kind: '@objc', symbol: 'fire', why: 'test' },
  ];
  const r = checkFiles(['a/T.swift', 'a/Shim.m', 'missing.swift'], dir, allowed);
  assert.deepEqual(r.files, ['a/Shim.m']);
  assert.deepEqual(
    r.uses.map((u) => `${u.file}:${u.line} ${u.kind} ${u.symbol}`),
    ['a/T.swift:3 @objc other'],
  );
  assert.deepEqual(
    r.stale.map((a) => a.file),
    ['a/Gone.swift'],
  );
  // A partial scan (files given on the command line) does not report stale entries.
  assert.deepEqual(checkFiles(['a/T.swift'], dir, allowed, { whole: false }).stale, []);
});

test('an allow list entry under any directory matches a registry module and its bake add copies', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bake-no-objc-'));
  for (const d of ['registry/modules/share', 'app/native/share', 'app/native/sharer']) {
    mkdirSync(join(dir, d), { recursive: true });
    writeFileSync(join(dir, d, 'Share.ios.swift'), 'private final class ShareItem: NSObject {}\n');
  }
  const allowed = [{ file: '*/share/Share.ios.swift', kind: 'nsobject', symbol: 'ShareItem', why: 'test' }];
  const r = checkFiles(
    ['registry/modules/share/Share.ios.swift', 'app/native/share/Share.ios.swift', 'app/native/sharer/Share.ios.swift'],
    dir,
    allowed,
  );
  assert.deepEqual(
    r.uses.map((u) => u.file),
    ['app/native/sharer/Share.ios.swift'],
  );
  assert.deepEqual(r.stale, []);
});

test('every allow list entry says why', () => {
  for (const a of ALLOWED) {
    assert.ok(a.file && a.kind && a.symbol && a.why?.length > 3, JSON.stringify(a));
  }
});

test('the CLI reports path:line, kind and symbol and the fix, exit 1', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bake-no-objc-cli-'));
  const file = join(dir, 'V.swift');
  writeFileSync(file, `let t = UITapGestureRecognizer(target: self, action: ${sel}(tapped(_:)))\n`);
  const r = spawnSync(process.execPath, [script, file], { encoding: 'utf8', cwd: dir });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /V\.swift:1: #selector tapped:/);
  assert.match(r.stderr, /BakeNativeTargetAction/);
});

test('the repository has no Objective-C outside the allow list', () => {
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
