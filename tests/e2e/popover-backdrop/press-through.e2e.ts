import { expect, test } from 'e2e';

// tests/popover-backdrop: with a menu (an auto popover) open, a press on a button outside it
// runs that button's click and closes the menu, as in Chromium. On native targets the press once
// only closed the menu: the popover's `::backdrop` (styled by any `::backdrop` rule, as
// Tailwind's preflight writes one) took it.

const BUNDLE = 'com.bakenative.examples.brownfield';

async function pressThrough(screen: any) {
  await screen.getByRole('button', 'Actions').tap();
  await expect(screen.getByRole('menuitem', 'Copy')).toBeVisible();
  await screen.getByRole('button', 'Count').tap();
  await expect(screen.getByText('Pressed 1 time')).toBeVisible();
  await expect(screen.getByRole('menuitem', 'Copy')).toBeHidden();
}

test(
  'a press outside an open menu reaches the button under it (Chromium)',
  { platforms: ['web'] },
  async ({ app, screen }) => {
    await app.open('/');
    await pressThrough(screen);
  },
);

test(
  'a press outside an open menu reaches the button under it (iOS)',
  { platforms: ['ios'] },
  async ({ device, screen }: any) => {
    await device.openApp(BUNDLE, {
      relaunch: true,
      launchArguments: ['-BakeE2EOpen', 'popover-backdrop', '-AppleLanguages', '(en)'],
    });
    await pressThrough(screen);
  },
);
