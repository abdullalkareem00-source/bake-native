import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { onTestFinished, test } from 'vitest';
import { sessionLauncher } from '../src/mobile-session.ts';
import { checkMobileTools } from '../src/mobile-doctor.ts';
import { packageArgs } from '../cli/mobile.ts';

const bake = fileURLToPath(new URL('../dist/bake.js', import.meta.url));

test('invalid mobile requests fail before building or selecting a device', () => {
  const root = mkdtempSync(join(tmpdir(), 'bake-mobile-invalid-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, 'bake.config.ts'), "export default {targets:['ios'],app:{appId:'com.example.sample'}}");
  const cases = [
    ['run android', /android.*ios/i],
    ['run ios -t ios', /platform once/],
    ['package ios --standalone --device --simulator', /--simulator conflicts/],
    ['package --standalone -t ios --embedded', /feature packages/],
    ['package android --standalone --aab --apk', /Choose one/],
    ['package -t ios --ipa', /--standalone/],
    ['package ios,android --name Test', /android.*ios/i],
    ['package ios --standalone --export-options foo', /requires --ipa/],
    ['package ios --name BakeNativeKit', /clashes/],
    ['package ios --standalone', /project.yml/],
  ] as const;
  for (const [args, pattern] of cases) {
    const result = spawnSync(process.execPath, [bake, ...args.split(' '), '--root', root, '--json'], {
      encoding: 'utf8',
    });
    assert.equal(result.status, 2, `${args}: ${result.stderr}`);
    assert.match(result.stderr, pattern, `${args}: ${result.stderr}`);
    assert.equal(result.stdout, '');
  }
  assert.equal(existsSync(join(root, 'dist')), false);
}, 30_000);

test('platform aliases preserve package subcommands and path arguments', () => {
  assert.deepEqual(packageArgs(['package', '-t', 'android,ios', '--name', 'Cart']), [
    'package',
    'ios,android',
    '--name',
    'Cart',
  ]);
  assert.deepEqual(packageArgs(['package', 'mac', '--standalone']), ['package', 'desktop', '--target', 'mac']);
  const args = ['package', 'host-check', '--target', 'android', 'example.aar'];
  assert.deepEqual(packageArgs(args), args);
});

test('doctor distinguishes optional device signing from required Xcode tools', () => {
  const checks = checkMobileTools(tmpdir(), 'ios', (cmd) => {
    if (cmd === 'xcodegen') throw new Error('missing xcodegen');
    return cmd === 'security' ? '0 valid identities found' : 'probe';
  });
  assert.equal(checks.ok, false);
  assert.equal(checks.checks.find((c) => c.name === 'Signing')?.status, 'warning');
  assert.equal(checks.checks.find((c) => c.name === 'XcodeGen')?.status, 'error');
  assert.equal(
    checks.checks.some((c) => c.name === 'ADB'),
    false,
  );
});

test('agent-device sessions keep platform, session and artifact path intact and stop on failed install', () => {
  assert.throws(() => sessionLauncher('ios', 'my-session', { device: true }), /local device/);
  const wrong = sessionLauncher('ios', 'demo', {}, (_cmd, args) => {
    assert.equal(args[0], 'session');
    return JSON.stringify({
      data: {
        sessions: [
          { name: 'demo', platform: 'android' },
          { name: 'otherdemo', platform: 'ios' },
        ],
      },
    });
  });
  assert.throws(() => wrong('app', 'com.example.app'), /No open ios/);
  const calls: string[][] = [];
  const launch = sessionLauncher('ios', 'my-session', {}, (cmd, args) => {
    calls.push([cmd, ...args]);
    if (args[0] === 'session')
      return JSON.stringify({ data: { sessions: [{ name: 'proxy:my-session', platform: 'ios' }] } });
    return '';
  });
  launch('/tmp/App Name.app', 'com.example.app');
  assert.deepEqual(calls.slice(-2), [
    ['agent-device', 'install', '/tmp/App Name.app', '--platform', 'ios', '--session', 'my-session'],
    [
      'agent-device',
      'open',
      'com.example.app',
      '--relaunch',
      '--no-snapshot',
      '--timeout',
      '240000',
      '--platform',
      'ios',
      '--session',
      'my-session',
    ],
  ]);
  const failing = sessionLauncher('android', 'test', {}, (_cmd, args) => {
    if (args[0] === 'session') return JSON.stringify({ data: { sessions: [{ name: 'test', platform: 'android' }] } });
    throw new Error(args[0]);
  });
  assert.throws(() => failing('app.apk', 'com.example.app'), /install/);
});
