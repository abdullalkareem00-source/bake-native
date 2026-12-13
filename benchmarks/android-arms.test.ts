import assert from 'node:assert/strict';
import { test } from 'vitest';
import { androidArms, checkAndroidApks } from './android-arms.ts';

test('separate APK variants are required even for apps that reuse an Android package ID', () => {
  const byId = (arms, id) => arms.find((arm) => arm.id === id);
  const list = androidArms('A');
  const balls = androidArms('B', 300);
  const cold = androidArms('C');
  for (const id of ['nitro-ui', 'react-native']) {
    assert.equal(byId(balls, id).bundleId, byId(cold, id).bundleId);
    assert.notEqual(byId(balls, id).apkPath, byId(cold, id).apkPath);
  }
  assert.equal(byId(list, 'react-native').apkPath, byId(balls, 'react-native').apkPath);
  assert.throws(
    () => checkAndroidApks([{ apkPath: new URL('./missing-bench-release.apk', import.meta.url) }]),
    /Missing Android benchmark release APKs/,
  );
  for (const arm of balls) {
    for (const args of [arm.launchArgs, arm.videoLaunchArgs]) {
      assert.deepEqual(args.slice(-3), ['--ei', 'ball_count', '300']);
    }
  }
  const interaction = androidArms('D', 50);
  assert.equal(interaction.length, 4);
  for (const arm of interaction) {
    assert.deepEqual(arm.launchArgs.slice(-3), ['--ei', 'tap_delay_ms', '50']);
  }
  const large20 = androidArms('E');
  assert.equal(large20.length, 4);
  for (const id of ['nitro-ui', 'react-native']) {
    assert.notEqual(byId(large20, id).apkPath, byId(cold, id).apkPath);
  }
});
