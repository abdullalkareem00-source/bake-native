import { fileURLToPath } from 'node:url';
import { expect } from 'e2e';
import { test } from '../android/fixtures.ts';

const apk =
  process.env.BAKE_ANDROID_AAR_APK ??
  fileURLToPath(new URL('../../android-runtime-aar/app/build/outputs/apk/debug/app-debug.apk', import.meta.url));
const pkg = 'com.bakenative.aarapp';

test(
  'an AAR consumer calls a generated module and updates a native view through its event',
  {
    platforms: ['android'],
    timeout: 120000,
    video: 'off',
  },
  async ({ adb, screen }) => {
    await adb.install(apk);
    try {
      await adb.shell(`am force-stop ${pkg}`);
      await adb.shell(`am start -W -n ${pkg}/.MainActivity`);
      await expect(screen.getByText('AAR consumer', { exact: true })).toBeVisible();
      await expect(screen.getByText('Generated module answered', { exact: true })).toBeVisible();
      const button = screen.getByText('Before tap', { exact: true });
      await expect(button).toBeVisible();
      await button.tap();
      await expect(screen.getByText('Pressed Before tap', { exact: true })).toBeVisible();
      await expect(screen.getByText('After tap', { exact: true })).toBeVisible();
    } finally {
      await adb.shell(`am force-stop ${pkg}`);
    }
  },
);
