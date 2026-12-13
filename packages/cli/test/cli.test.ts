import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, onTestFinished } from 'vitest';
import { fileURLToPath } from 'node:url';

const bake = fileURLToPath(new URL('../dist/bake.js', import.meta.url));

test("--version prints @bake-native/core's version", () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const result = spawnSync(process.execPath, [bake, '--version'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), version);
});

test('bake inspect --help describes every command and option', () => {
  const result = spawnSync(process.execPath, [bake, 'inspect', '--help'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const entries = result.stdout.split('\n').filter((line) => /^ {2}\S/.test(line));
  assert.ok(entries.length >= 19, result.stdout);
  for (const line of entries) assert.match(line, /^ {2}\S+(?: \S+){0,2} {2,}\S/, `no description: ${line}`);
});

test('build rejects the whole target list before preparing the project', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'bake-cli-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  for (const [targets, expected] of [
    ['web,linux', /Unknown target "linux"/],
    [', ', /Specify at least one target/],
  ]) {
    const env = { ...process.env, NO_COLOR: '1' };
    delete env.FORCE_COLOR;
    const result = spawnSync(process.execPath, [bake, 'build', '-t', targets, '--root', root, '--json'], {
      encoding: 'utf8',
      env,
    });
    assert.equal(result.status, 2);
    assert.match(result.stderr, expected);
    assert.equal(result.stdout, '');
  }
  assert.equal(existsSync(join(root, '.bake')), false);
});

test('a target list separated by spaces (PowerShell `-t web,linux` through a .ps1 shim) is one list', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'bake-cli-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  for (const command of ['build', 'dev']) {
    const env = { ...process.env, NO_COLOR: '1' };
    delete env.FORCE_COLOR;
    const result = spawnSync(process.execPath, [bake, command, '-t', 'web linux', '--root', root], {
      encoding: 'utf8',
      env,
    });
    assert.equal(result.status, 2, command);
    assert.match(result.stderr, /Unknown target "linux"/, command);
    assert.equal(existsSync(join(root, '.bake')), false, command);
  }
});

test('build resolves its compiler from the app even when the linked CLI has development tools', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'bake-no-peers-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/App.tsx'), 'export default function App() { return <div>Ready</div>; }');
  const env = { ...process.env };
  delete env.NODE_PATH;
  const result = spawnSync(process.execPath, [bake, 'build', '--root', root, '-t', 'web'], { encoding: 'utf8', env });
  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /Cannot resolve @bake-native\/react\/(compiler|renderer).*Install @bake-native\/react and react/,
  );
  assert.equal(existsSync(join(root, '.bake')), false);
  assert.equal(existsSync(join(root, 'node_modules')), false);
});
