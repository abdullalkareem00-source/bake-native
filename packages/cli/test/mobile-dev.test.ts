import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { onTestFinished, test, vi } from 'vitest';
import { runMobileDev } from '../cli/dev.ts';
import { pruneDevBuilds } from '../src/dev-builds.ts';
import { devCommand } from '../src/dev.ts';
import { iosDeviceReload, pushAndroidDevBundle } from '../src/mobile-dev.ts';

vi.mock('../src/dev.ts', () => ({ devCommand: vi.fn() }));

test('a debug launch reuses the selected device and installed identity, even on a physical iPhone', async () => {
  const root = mkdtempSync(join(tmpdir(), 'bake-run-dev-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const common = { root, appId: 'com.example.checkout', json: true, strictAot: false, viewport: '393x852' };
  for (const target of ['ios', 'android'] as const) {
    for (const physical of [true, false]) {
      const id = physical ? 'phone-id' : 'virtual-id';
      await runMobileDev({ ...common, target, physical, id });
      const [opts] = vi.mocked(devCommand).mock.lastCall!;
      assert.deepEqual(opts.targets, [target]);
      assert.equal(opts.iosDevice, target === 'ios' && physical ? id : undefined);
      assert.equal(opts.udid, target === 'ios' && !physical ? id : undefined);
      assert.equal(opts.serial, target === 'android' ? id : undefined);
      assert.equal(target === 'ios' ? opts.bundleId : opts.package, common.appId);
      assert.equal(opts.json, true);
      assert.equal(opts.once, false);
      assert.equal(opts.strictAot, false);
      assert.equal(opts.viewport, common.viewport);
      assert.equal(opts.hermescFlags, '-O0');
    }
  }
});

test('physical iOS stages each full build before launching it and preserves the last good slot on failure', async () => {
  const calls: string[][] = [];
  let fail: string | undefined;
  const bundleId = 'com.example.app';
  const reload = iosDeviceReload('phone', bundleId, async (...args) => {
    calls.push(args);
    if (args.includes(fail!)) throw new Error('offline');
  });
  await reload('dir with spaces');
  const [copy, launch] = calls;
  assert.deepEqual(copy.slice(0, 5), ['device', 'copy', 'to', '--device', 'phone']);
  const value = (args: string[], key: string) => args[args.indexOf(key) + 1];
  assert.equal(value(copy, '--domain-type'), 'appDataContainer');
  assert.equal(value(copy, '--domain-identifier'), bundleId);
  assert.equal(value(copy, '--source'), resolve('dir with spaces'));
  assert.deepEqual(launch.slice(0, 5), ['device', 'process', 'launch', '--device', 'phone']);
  assert.equal(launch.at(-1), bundleId);
  assert.ok(launch.includes('--terminate-existing'));
  const destination = (args: string[]) => value(args, '--destination');
  assert.deepEqual(JSON.parse(value(launch, '--environment-variables')), { BAKE_BUNDLE: destination(copy) });
  fail = 'copy';
  await assert.rejects(reload('bad'), /offline/);
  assert.equal(calls.length, 3);
  fail = 'launch';
  await assert.rejects(reload('next'), /offline/);
  fail = undefined;
  await reload('fixed');
  assert.notEqual(destination(calls[2]), destination(copy));
  assert.equal(destination(calls[2]), destination(calls[3]));
  assert.equal(destination(calls[2]), destination(calls[5]));
});

test('Android copies the whole bundle under the installed package and checks the staged bytecode', async () => {
  const calls: string[][] = [];
  const path = await pushAndroidDevBundle(async (...args) => calls.push(args), 'org.example.app', 'my bundle', 4);
  assert.equal(path, '/data/user/0/org.example.app/files/bake-dev/4');
  const stage = calls[0].at(-1);
  assert.deepEqual(calls[1], ['push', resolve('my bundle'), stage + '/bundle']);
  assert.match(calls[2][1], /run-as org\.example\.app test -f files\/bake-dev\/4\/app\.hbc$/);
  assert.deepEqual(calls[3], ['shell', 'rm', '-rf', stage]);
});

test('Android does not treat successful staging cleanup as a successful transfer', async () => {
  const calls: string[][] = [];
  const adb = async (...args: string[]) => {
    calls.push(args);
    if (args[1].includes('run-as')) throw new Error('cannot unpack');
  };
  await assert.rejects(pushAndroidDevBundle(adb, 'org.example.app', 'dir', 2), /cannot unpack/);
  assert.deepEqual(calls.at(-1), ['shell', 'rm', '-rf', calls[0].at(-1)]);
});

test('patch rounds preserve every live bundle until its host moves to a new full build', () => {
  const root = mkdtempSync(join(tmpdir(), 'bake-dev-builds-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  for (const path of ['1/ios', '2/android', '3/ios', '4/ios', 'host']) mkdirSync(join(root, path), { recursive: true });
  const current = join(root, '4');
  pruneDevBuilds(current, [join(root, '1/ios'), join(root, '2/android'), undefined]);
  assert.deepEqual(readdirSync(root).sort(), ['1', '2', '4', 'host']);
  pruneDevBuilds(current, [join(root, '4/ios'), join(root, '2/android')]);
  assert.deepEqual(readdirSync(root).sort(), ['2', '4', 'host']);
});
