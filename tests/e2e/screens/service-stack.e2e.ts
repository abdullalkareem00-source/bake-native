import { expect, test } from 'e2e';
import { createAdb } from '@bake-native/testing/adb';
import { BUNDLES } from '@bake-native/testing/targets';

// The home lists the photo library on both renderer tabs (a native host demo, not a screen of
// either renderer), so it opens from each.
for (const tab of ['react', 'octane'])
  test(
    `photo zoom and a standard push stay inside the gallery service (${tab} tab)`,
    { platforms: ['ios', 'android'] },
    async ({ device, platform, screen }) => {
      const android = platform === 'android';
      const adb = android
        ? createAdb({
            serial: process.env.E2E_ANDROID_SERIAL ?? '',
            server: process.env.E2E_ADB_SERVER_SOCKET,
          })
        : undefined;
      // The home opens on the tab the test names (-BakeE2ETab); the photo library is on both.
      const launchArguments = android ? ['-e', 'BakeE2ETab', tab] : ['-BakeE2ETab', tab];
      await device.openApp(android ? BUNDLES.androidBrownfield : BUNDLES.iosBrownfield, {
        relaunch: true,
        launchArguments,
      });
      const entry = screen.getByText('BakeNative Navigation', { exact: true });
      await expect(entry).toBeVisible();
      await entry.tap();

      const library = screen.getByText('Library', { exact: true });
      const coast = screen.getByLabel('Blue Coast', { exact: true });
      await expect(library).toBeVisible();
      await expect(entry).not.toBeVisible();
      await coast.tap();

      const info = screen.getByRole('button', 'Photo info');
      await expect(screen.getByTestId('expanded-photo')).toBeVisible();
      await expect(info).toBeVisible();
      if (adb) {
        const activities = await adb.shell('dumpsys activity activities');
        // One app for both tabs (BUNDLES.androidBrownfield) shows the photo library in its ExampleActivity.
        expect(activities).toMatch(
          /(?:topResumedActivity|mResumedActivity).*com\.bakenative\.examples\.brownfield\/com\.bakenative\.examples\.brownfield\.ExampleActivity/,
        );
        const pid = (await adb.shell(`pidof ${BUNDLES.androidBrownfield}`)).trim();
        const log = (await adb.raw(['logcat', '--pid', pid, '-d', '-s', 'BrownfieldOpen:I'])).toString('utf8');
        const postponed = log.lastIndexOf('open brownfield-embed: shared element postponed');
        const requested = log.lastIndexOf('open brownfield-embed: shared element resume requested by JS');
        const ready = log.lastIndexOf('open brownfield-embed: shared element ready');
        const started = log.lastIndexOf('open brownfield-embed: shared element started');
        expect(postponed).toBeGreaterThanOrEqual(0);
        expect(requested).toBeGreaterThan(postponed);
        expect(ready).toBeGreaterThan(postponed);
        expect(started).toBeGreaterThan(Math.max(ready, requested));
        expect(log.slice(postponed, started)).not.toContain('shared element timed out');
      }

      await info.tap();
      await expect(
        screen.getByText('Clear water below the cliffs on a bright morning.', { exact: true }),
      ).toBeVisible();
      await screen.getByRole('button', 'Back to photo').tap();
      await expect(info).toBeVisible();
      await screen.getByRole('button', 'Back to library').tap();
      await expect(library).toBeVisible();

      await screen.getByLabel('The Lighthouse', { exact: true }).tap();
      await expect(screen.getByRole('image', 'The Lighthouse')).toBeVisible();
      await screen.getByRole('button', 'Back to library').tap();
      await expect(library).toBeVisible();

      await screen.getByRole('button', 'Close').tap();
      await expect(entry).toBeVisible();
    },
  );
