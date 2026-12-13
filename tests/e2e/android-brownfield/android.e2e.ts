import { expect } from 'e2e';
import { test } from '../android/fixtures.ts';
import { CATALOG, PKG, apk, buildBundle, pushBundle } from './host.ts';

test(
  'a button inside a translated parent receives taps at its visible bounds',
  {
    platforms: ['android'],
    timeout: 600000,
    video: 'off',
  },
  async ({ adb, screen }) => {
    await adb.install(apk());
    const name = 'translated-button';
    const bundle = await pushBundle(adb, buildBundle('tests/e2e/android/fixtures/translated-button'), name);
    try {
      await adb.shell(`am force-stop ${PKG}`);
      await adb.shell(`am start -W -n ${CATALOG} --es open ${name} --es bundle ${bundle}`);
      const origin = screen.getByRole('button', 'Origin');
      await expect(origin).toBeVisible();
      const { x, y, width, height } = (await origin.boundingBox())!;
      // The second button starts one row below Origin. Its parent moves it 1.5 widths
      // right and one row up. Derive both points independently of its reported bounds.
      await screen.tapAt({ x: x + width / 2, y: y + 1.5 * height });
      await expect(screen.getByRole('button', 'Count 0')).toBeVisible();
      const center = { x: x + 2 * width, y: y + height / 2 };
      await screen.tapAt(center);
      const updated = screen.getByRole('button', 'Count 1');
      await expect(updated).toBeVisible();
      const bounds = (await updated.boundingBox())!;
      expect(Math.abs(bounds.x + bounds.width / 2 - center.x)).toBeLessThanOrEqual(2);
      expect(Math.abs(bounds.y + bounds.height / 2 - center.y)).toBeLessThanOrEqual(2);
    } finally {
      await adb.shell(`am force-stop ${PKG}`);
      await adb.shell(`rm -rf /sdcard/Android/data/${PKG}/files/${bundle}`);
    }
  },
);
