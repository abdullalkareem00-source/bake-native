// tools/check-process.ts: tool copies keep their file name (.exe on Windows), and steps run
// without `nice` where there is none.
//   node --test tools/check-process.test.ts
import assert from 'node:assert/strict';
import { join, win32 } from 'node:path';
import { test } from 'vitest';
import { niceAvailable, niceCommand, noNiceNote, resolveCommand, toolCopyPath } from './check-process.ts';

test('a copied tool keeps its file name, .exe included', () => {
  assert.equal(
    toolCopyPath(join('state', 'bin'), join('target', 'release', 'bake-css-lint')),
    join('state', 'bin', 'bake-css-lint'),
  );
  // cargo's `executable` on Windows: the copy must keep `.exe`, or `bake-css-lint --version` cannot run.
  const windowsExe = 'C:\\build\\target\\x86_64-pc-windows-msvc\\release\\bake-css-lint.exe';
  assert.equal(win32.basename(windowsExe), 'bake-css-lint.exe');
  if (process.platform === 'win32')
    assert.equal(toolCopyPath('C:\\state\\bin', windowsExe), 'C:\\state\\bin\\bake-css-lint.exe');
  else assert.equal(toolCopyPath('/state/bin', '/target/release/bake-frame.exe'), '/state/bin/bake-frame.exe');
});

test('steps run under nice when it is there, and as is when it is not', () => {
  const where = { npmExecPath: undefined };
  assert.deepEqual(niceCommand('cargo', ['test'], { niceness: 10, nice: true, ...where }), [
    'nice',
    ['-n', '10', 'cargo', 'test'],
  ]);
  assert.deepEqual(niceCommand('cargo', ['test'], { niceness: 10, nice: false, ...where }), ['cargo', ['test']]);
});

test("pnpm runs as node and pnpm's script when pnpm check started the run", () => {
  const where = { execPath: 'C:\\node\\node.exe', npmExecPath: 'C:\\pnpm\\bin\\pnpm.cjs' };
  assert.deepEqual(resolveCommand('pnpm', ['--filter', 'x', 'build'], where), [
    'C:\\node\\node.exe',
    ['C:\\pnpm\\bin\\pnpm.cjs', '--filter', 'x', 'build'],
  ]);
  assert.deepEqual(niceCommand('pnpm', ['build'], { niceness: 10, nice: false, ...where }), [
    'C:\\node\\node.exe',
    ['C:\\pnpm\\bin\\pnpm.cjs', 'build'],
  ]);
  // corepack's pnpm.mjs, and the standalone pnpm.exe.
  assert.deepEqual(
    resolveCommand('pnpm', ['build'], { execPath: '/node', npmExecPath: '/corepack/pnpm/11.25.0/bin/pnpm.mjs' }),
    ['/node', ['/corepack/pnpm/11.25.0/bin/pnpm.mjs', 'build']],
  );
  assert.deepEqual(
    resolveCommand('pnpm', ['build'], { npmExecPath: 'C:\\Users\\me\\AppData\\Local\\pnpm\\pnpm.exe' }),
    ['C:\\Users\\me\\AppData\\Local\\pnpm\\pnpm.exe', ['build']],
  );
  // Started another way (node tools/check.ts, or npm): pnpm from PATH.
  assert.deepEqual(resolveCommand('pnpm', ['build'], { npmExecPath: undefined }), ['pnpm', ['build']]);
  assert.deepEqual(resolveCommand('pnpm', ['build'], { npmExecPath: '/usr/lib/node_modules/npm/bin/npm-cli.js' }), [
    'pnpm',
    ['build'],
  ]);
  assert.deepEqual(resolveCommand('node', ['x.ts'], where), ['node', ['x.ts']]);
});

test('nice is found by running it', () => {
  assert.equal(
    niceAvailable(() => ({ status: 0 })),
    true,
  );
  // Not on PATH (spawn ENOENT), or it fails.
  assert.equal(
    niceAvailable(() => ({ error: Object.assign(new Error('spawn nice ENOENT'), { code: 'ENOENT' }), status: null })),
    false,
  );
  assert.equal(
    niceAvailable(() => ({ status: 1 })),
    false,
  );
});

test('without nice, the note says where Windows has it', () => {
  assert.match(noNiceNote('win32'), /Git for Windows' usr\\bin/);
  assert.doesNotMatch(noNiceNote('darwin'), /Git/);
});
