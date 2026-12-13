// node --test tools/check-cargo-outputs.test.ts
// tools/check-cargo-outputs.ts: an unhashed (cdylib / dylib) lib that cargo builds twice in one
// run is caught, the shapes that are safe pass, and the repository's Rust workspace passes.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { test } from 'vitest';
import { fileURLToPath } from 'node:url';
import { outputCollisions, workspaceMetadata } from './check-cargo-outputs.ts';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = (name, kind, crate_types = kind) => ({ name, kind, crate_types });
const pkg = (name, ...targets) => ({ name, targets });
const names = (...packages) => outputCollisions({ packages }).map((i) => i.package);

test('a cdylib lib next to a bin or an integration test is caught', () => {
  // The shape that failed: `cargo test --release` built the lib for the tests (unwind) and for the
  // bin (abort) into one deps/libbake_layout_taffy_eval.rlib.
  const evalPkg = pkg(
    'bake-layout-taffy-eval',
    target('bake_layout_taffy_eval', ['rlib', 'cdylib']),
    target('bake-layout-taffy-eval', ['bin']),
    target('taffy_followups', ['test']),
  );
  assert.deepEqual(names(evalPkg), ['bake-layout-taffy-eval']);
  const [issue] = outputCollisions({ packages: [evalPkg] });
  assert.match(issue.message, /libbake_layout_taffy_eval\.rlib/);
  assert.match(issue.message, /--crate-type cdylib/);
  assert.deepEqual(names(pkg('a', target('a', ['dylib']), target('ex', ['example']))), ['a']);
  assert.deepEqual(names(pkg('b', target('b', ['cdylib', 'rlib']), target('t', ['test']))), ['b']);
});

test('hashed libs, a cdylib alone, and cdylib examples pass', () => {
  assert.deepEqual(
    names(
      pkg(
        'bake-layout-taffy-eval',
        target('bake_layout_taffy_eval', ['rlib']),
        target('bake-layout-taffy-eval', ['bin']),
        target('t', ['test']),
      ),
      pkg(
        'bake-host-android',
        target('bake_host_android', ['cdylib', 'rlib']),
        target('build-script-build', ['custom-build']),
      ),
      pkg('bake-css', target('bake_css', ['lib']), target('probe', ['example'], ['cdylib']), target('t', ['test'])),
    ),
    [],
  );
});

test(
  'the Rust workspace has no lib that two builds write',
  { skip: spawnSync('cargo', ['--version'], { stdio: 'ignore' }).status !== 0 },
  () => {
    assert.deepEqual(
      outputCollisions(workspaceMetadata(join(repo, 'native/rust/Cargo.toml'))).map((i) => i.message),
      [],
    );
  },
);
