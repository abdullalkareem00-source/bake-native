import { test } from '../android/fixtures.ts';
import { exampleApk } from '../android-app/build.ts';
import { drag, scrimStaysOverTheScreen, wheel } from '../modal-scrim';
import type { Modal } from '../modal-scrim';

// A Dialog's and a bottom Sheet's scrim covers the whole screen and stays there while the page
// behind is scrolled at, and the Sheet sits on the screen's bottom edge (examples/shadcn: both
// are popovers in the top layer, the scrim their `::backdrop`, a fixed box with `inset: 0`).
// Chromium is the reference. On iOS the page lies inside the navigation bar, the home indicator
// and, in landscape, the safe areas on both sides: the scrim and the Sheet reach the screen's
// edges through them, in portrait and in landscape (scrim-coverage.ts, modal-scrim.ts).

const APP = 'com.bakenative.examples.brownfield';
const settle = () => new Promise((r) => setTimeout(r, 900));

const modals: Modal[] = [
  { kind: 'dialog', opener: 'Invite people', reveal: 'down', title: 'Invite to Acme' },
  { kind: 'sheet', opener: 'Review seat change', reveal: 'down', title: 'Change seats' },
];

for (const m of modals) {
  test(
    `the ${m.kind}'s scrim covers the screen and stays put (web)`,
    { platforms: ['web'] },
    async ({ app, screen }: any) => {
      await app.open('/');
      await scrimStaysOverTheScreen(app, screen, { width: 402, height: 874 }, m, wheel, `web ${m.kind}`);
    },
  );

  for (const orientation of ['portrait', 'landscape-left'] as const) {
    test(
      `the ${m.kind}'s scrim covers the screen and its bands and stays put (iOS, ${orientation})`,
      { platforms: ['ios'], timeout: 240000 },
      async ({ app, device, screen }: any) => {
        await device.setAppearance('light');
        try {
          // Orientation needs the app's session, so the app opens first.
          await device.openApp(APP, {
            relaunch: true,
            launchArguments: ['-BakeE2EOpen', 'shadcn', '-BakeE2ERotates', 'YES'],
          });
          await device.setOrientation(orientation);
          await settle();
          await scrimStaysOverTheScreen(app, screen, await device.viewport(), m, drag, `ios ${orientation} ${m.kind}`);
        } finally {
          await device.setOrientation('portrait');
        }
      },
    );
  }

  // The example app (examples/android, edge to edge: the system bars are the page's safe-area
  // insets, so the layout viewport is the screen). Runs on the PC lane (e2e.shadcn.config.ts).
  test(
    `the ${m.kind}'s scrim covers the screen and stays put (Android)`,
    { platforms: ['android'], timeout: 600000 },
    async ({ adb, app, device, screen }: any) => {
      await adb.install(process.env.BAKE_ANDROID_APP_APK ?? exampleApk('shadcn'));
      await device.setAppearance('light');
      await device.openApp('com.bakenative.example', { relaunch: true });
      await settle();
      await scrimStaysOverTheScreen(app, screen, await device.viewport(), m, drag, `android ${m.kind}`);
    },
  );
}
