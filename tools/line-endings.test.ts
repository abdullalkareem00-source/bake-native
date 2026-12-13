// node --test tools/line-endings.test.ts
// Line endings (.gitattributes): text files are LF in the index, and a checkout with
// core.autocrlf=true (Git for Windows' default) still writes them with LF, so a checked-in
// generated file equals its generator's output on Windows too. Windows scripts check out CRLF.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, onTestFinished } from 'vitest';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

function git(args, cwd = root) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 << 20 });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
}

// Checked-in files that a check compares with a generator's output, and shell scripts.
const LF = [
  'native/rust/crates/bake-host-android/src/natives.rs', // tools/build-android-aar/natives.ts
  'packages/core/public-api.txt', // tools/check-js-api.ts
  'native/swift-public-api.txt', // tools/check-swift-api.ts
  'native/native-public-api.txt', // tools/check-native-api.ts
  'native/android/kotlin-public-api.txt', // tools/check-kotlin-api.ts
  'native/android/bakenative/src/main/kotlin/com/bakenative/BakeNativeRootView.kt',
  'native/rust/crates/bake-core/src/lib.rs',
  'tests/native-specs/Probe.schema.json', // tools/native-specs.ts
  'native/uikit/Sources/BakeNativeRootView.swift',
  'docs/content/docs/reference/support.mdx', // tools/native-support.ts
  'registry/r/index.json', // bake modules build
  'examples/shadcn/src/styles.css', // examples/shadcn/tailwind.ts
  'tools/build-rust-apple.sh',
  'packages/create-bake-app/templates/base/ios/build.sh',
  'native/android/gradlew',
];
const CRLF = ['native/android/gradlew.bat', 'tools/build-hermes/windows.ps1'];

test('no text file has CRLF in the index', () => {
  const crlf = git(['ls-files', '--eol'])
    .split('\n')
    .filter((l) => /^i\/(crlf|mixed)\b/.test(l));
  assert.deepEqual(crlf, [], 'run git add --renormalize .');
});

test('a core.autocrlf=true checkout writes LF, and CRLF for Windows scripts', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'bake-eol-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  // --shared: the clone reads this repository's objects in place (nothing is copied).
  git(['clone', '-q', '--shared', '--no-checkout', '-c', 'core.autocrlf=true', root, dir]);
  // This tree's .gitattributes (it may not be committed yet), in the index and the work tree.
  copyFileSync(join(root, '.gitattributes'), join(dir, '.gitattributes'));
  git(['add', '.gitattributes'], dir);
  const head = git(['rev-parse', 'HEAD']).trim();
  const inHead = new Set(git(['ls-tree', '-r', '--name-only', head]).split('\n'));
  const checkoutLF = LF.filter((p) => inHead.has(p));
  const checkoutCRLF = CRLF.filter((p) => inHead.has(p));
  git(['checkout', head, '--', ...checkoutLF, ...checkoutCRLF], dir);
  for (const path of checkoutLF) assert.ok(!readFileSync(join(dir, path), 'utf8').includes('\r'), `${path} has CRLF`);
  for (const path of LF.filter((p) => !inHead.has(p)))
    assert.ok(!readFileSync(join(root, path), 'utf8').includes('\r'), `${path} has CRLF`);
  for (const path of checkoutCRLF) {
    const text = readFileSync(join(dir, path), 'utf8');
    assert.ok(text.includes('\r\n') && !/(^|[^\r])\n/.test(text), `${path} is not CRLF`);
  }
});
