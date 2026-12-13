import { expect, test } from 'e2e';

// Close requests and CloseWatcher (tests/close-watcher/react, e2e.close-watcher.config.ts). The
// screen opens an in-app panel that a `CloseWatcher` closes. A close request (Android's system
// back; Escape on a keyboard on Windows and in Chromium, the reference) goes
// to the newest close watcher: the panel closes and the screen stays. With "Keep the panel" on,
// the watcher's `cancel` is canceled and the panel stays. With the panel closed there is no
// watcher, and Android's back is the Activity's again: the screen goes away.
//
// Before this, `CloseWatcher` was a build error on native targets and Android's back finished the
// screen's Activity from inside the panel.

const SCREEN = 'react/close-watcher';
type Fixtures = { app: any; device: any; platform: string; screen: any };

async function open({ app, device, platform }: Fixtures) {
  if (platform === 'web') return app.open('/');
  if (platform === 'windows') return;
  const launchArguments =
    platform === 'ios' ? ['-BakeE2EOpen', SCREEN] : ['-e', 'BakeE2ENoTransitions', '1', '--es', 'open', SCREEN];
  await device.openApp('com.bakenative.examples.brownfield', { relaunch: true, launchArguments });
}

/** The platform's close request: system back on Android, Escape on Windows and in Chromium. The
 *  engines post keys without modifier state and the contract has no Browser Back key, so Windows'
 *  Back keys (Browser Back, Alt+Left, the mouse back button) are not driven here. */
async function closeRequest({ device, platform, screen }: Fixtures) {
  if (platform === 'android') return device.back();
  return screen.getByText('Close watcher').first().press('Escape');
}

async function openPanel(f: Fixtures) {
  await open(f);
  await f.screen.getByText('Open panel').first().tap();
  await f.screen.getByText('Panel open').first().waitFor();
}

test(
  'a close request closes the open panel and the screen stays',
  { platforms: ['web', 'android', 'windows'] },
  async ({ app, device, platform, screen }: Fixtures) => {
    const f = { app, device, platform, screen };
    await openPanel(f);
    await closeRequest(f);
    await expect(screen.getByText('Panel closed').first(), 'the watcher closed the panel').toBeVisible();
    await expect(screen.getByText('Closed by back: 1').first(), 'its close event ran once').toBeVisible();
    await expect(screen.getByText('Close watcher').first(), 'the screen is still there').toBeVisible();
  },
);

test(
  'a canceled cancel keeps the panel open',
  { platforms: ['web', 'android', 'windows'] },
  async ({ app, device, platform, screen }: Fixtures) => {
    const f = { app, device, platform, screen };
    await open(f);
    await screen.getByText('Keep the panel: off').first().tap();
    await screen.getByText('Open panel').first().tap();
    await screen.getByText('Panel open').first().waitFor();
    await closeRequest(f);
    await expect(screen.getByText('Kept on back: 1').first(), 'cancel ran and was canceled').toBeVisible();
    await expect(screen.getByText('Panel open').first(), 'the panel stays').toBeVisible();
    await expect(screen.getByText('Closed by back: 0').first()).toBeVisible();
  },
);

test(
  'with no close watcher, Android back leaves the screen',
  { platforms: ['android'] },
  async ({ app, device, platform, screen }: Fixtures) => {
    const f = { app, device, platform, screen };
    await openPanel(f);
    await screen.getByText('Close panel').first().tap();
    await screen.getByText('Panel closed').first().waitFor();
    await device.back();
    await expect(screen.getByText('Close watcher'), 'the Activity finished').toBeHidden();
  },
);

test(
  'the panel opens and closes through its own button (iOS has no system back)',
  { platforms: ['ios'] },
  async ({ app, device, platform, screen }: Fixtures) => {
    const f = { app, device, platform, screen };
    await openPanel(f);
    await screen.getByText('Close panel').first().tap();
    await expect(screen.getByText('Panel closed').first()).toBeVisible();
    await expect(screen.getByText('Closed by back: 0').first()).toBeVisible();
  },
);
