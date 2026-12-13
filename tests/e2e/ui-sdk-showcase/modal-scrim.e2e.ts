import { test } from 'e2e';
import { drag, scrimStaysOverTheScreen, wheel } from '../modal-scrim';
import type { Modal } from '../modal-scrim';

// The deploy dialog's and the service sheet's scrim covers the whole screen and stays there while
// the page behind scrolls, and the sheet sits on the screen's bottom edge
// (examples/ui-sdk-showcase: popovers with a `::backdrop` scrim and no scroll lock, so a drag on
// the scrim scrolls the page, as in Chromium).
//
// On iOS the brownfield app's page scrolls under a native large title that collapses as it
// scrolls, above the home indicator and, in landscape, inside the safe areas: the scrim was laid
// out in a layout viewport that moved up with the collapsing bar (sent again only once the scroll
// came to rest), so it rode up and left the bottom of the screen bright. It must cover every edge
// before and after the scroll, the bands included (scrim-coverage.ts, modal-scrim.ts).

const settle = () => new Promise((r) => setTimeout(r, 900));

const modals: Modal[] = [
  {
    kind: 'dialog',
    opener: 'Search commands',
    reveal: 'up',
    command: 'Deploy checkout-api v413',
    title: 'Choose how traffic moves to the new version.',
  },
  { kind: 'sheet', opener: 'Open checkout-api', reveal: 'down', title: 'Last deploy went out without errors.' },
];

for (const m of modals) {
  test(
    `the ${m.kind}'s scrim covers the screen and stays put while the page scrolls (web)`,
    { platforms: ['web'] },
    async ({ app, screen }) => {
      await app.open('/');
      await scrimStaysOverTheScreen(app, screen, { width: 440, height: 956 }, m, wheel, `web ${m.kind}`);
    },
  );

  for (const orientation of ['portrait', 'landscape-left'] as const) {
    test(
      `the ${m.kind}'s scrim covers the screen and its bands and stays put while the page scrolls (iOS, ${orientation})`,
      { platforms: ['ios'], timeout: 240000 },
      async ({ app, device, screen }: any) => {
        await device.setAppearance('light');
        try {
          // Orientation needs the app's session, so the app opens first.
          await device.openApp('com.bakenative.examples.brownfield', {
            relaunch: true,
            launchArguments: ['-BakeE2EOpen', 'ui-sdk-showcase', '-BakeE2ERotates', 'YES'],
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
}
