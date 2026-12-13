import { test } from 'e2e';
import { drag, scrimStaysOverTheScreen, wheel } from '../modal-scrim';
import type { Modal } from '../modal-scrim';

// The Dialog's scrim in examples/element-api (Octane, and its React port on the same stylesheet)
// covers the whole screen and stays there while the page behind scrolls, as a modal's scrim does
// in Chromium (scrim-coverage.ts, modal-scrim.ts).
//
// The scrim was `position: absolute; inset: 0` in the page box (`.app`), so it covered only the
// layout viewport: on iOS the Brownfield app's navigation bar, the status bar and the home
// indicator stayed bright, and in landscape the safe areas on both sides. It is `fixed` now, as
// shadcn/ui's is, and the host carries it through those bands.

const settle = () => new Promise((r) => setTimeout(r, 900));

const dialog: Modal = { kind: 'dialog', opener: 'Open dialog', reveal: 'down', title: 'Edit profile' };

test(
  "the dialog's scrim covers the screen and stays put while the page scrolls (web)",
  { platforms: ['web'] },
  async ({ app, screen }) => {
    await app.open('/');
    await scrimStaysOverTheScreen(app, screen, { width: 440, height: 956 }, dialog, wheel, 'web dialog');
  },
);

for (const [renderer, row] of [
  ['Octane', 'element-api'],
  ['React', 'react/element-api'],
] as const) {
  for (const orientation of ['portrait', 'landscape-left'] as const) {
    test(
      `the dialog's scrim covers the screen and its bands and stays put while the page scrolls (iOS, ${renderer}, ${orientation})`,
      { platforms: ['ios'], timeout: 240000 },
      async ({ app, device, screen }: any) => {
        await device.setAppearance('light');
        try {
          // Orientation needs the app's session, so the app opens first.
          await device.openApp('com.bakenative.examples.brownfield', {
            relaunch: true,
            launchArguments: ['-BakeE2EOpen', row, '-BakeE2ERotates', 'YES'],
          });
          await device.setOrientation(orientation);
          await settle();
          await scrimStaysOverTheScreen(
            app,
            screen,
            await device.viewport(),
            dialog,
            drag,
            `ios ${renderer} ${orientation} dialog`,
          );
        } finally {
          await device.setOrientation('portrait');
        }
      },
    );
  }
}
