import { expect, test } from 'e2e';

// A ref listener added in a mount effect (tests/mount-listener/react, e2e.mount-listener.config.ts):
// `ref.current.addEventListener('click', ...)` in a `useEffect` with no dependencies, the way
// React DOM code adds one. React runs the first render's mount effects in the same JS entry as
// the render: on a native host that is before the core's first commit and, in the brownfield app,
// before the baked first screen is adopted. The runtime used to refuse the call there
// (E_NO_LAYOUT, "not available before the first commit"); the error unmounted the React root and
// the screen went blank. A tap also never reached a click listener added with addEventListener:
// only a JSX onClick made the view clickable and got the core's click.
//
// Each launch checks that the screen keeps its content (the title, the button, the count at 0)
// and that a tap on the button reaches the listener (the count goes to 1). The button has no
// onClick: only the ref listener counts. On iOS and Android the screen opens twice, fresh (the
// baked first screen) and relaunched (the on-device frame cache); the web is React DOM in
// Chromium, the reference.

const SCREEN = 'react/mount-listener';
type Fixtures = { app: any; device: any; platform: string; screen: any };

async function open({ app, device, platform }: Fixtures) {
  if (platform === 'web') return app.open('/');
  const launchArguments =
    platform === 'ios' ? ['-BakeE2EOpen', SCREEN] : ['-e', 'BakeE2ENoTransitions', '1', '--es', 'open', SCREEN];
  await device.openApp('com.bakenative.examples.brownfield', { relaunch: true, launchArguments });
}

async function check(f: Fixtures, when: string) {
  const { screen } = f;
  await expect(screen.getByText('Mount listener').first(), `${when}: the screen keeps its title`).toBeVisible();
  await expect(screen.getByText('Ref listener taps: 0').first(), `${when}: the count is drawn`).toBeVisible();
  await screen.getByText('Count a tap').first().tap();
  await expect(
    screen.getByText('Ref listener taps: 1').first(),
    `${when}: the mount effect's listener counts the tap`,
  ).toBeVisible();
}

test('a listener a mount effect adds with addEventListener counts taps, and the screen keeps its content', async ({
  app,
  device,
  platform,
  screen,
}: Fixtures) => {
  const f = { app, device, platform, screen };
  await open(f);
  await check(f, f.platform === 'web' ? 'web' : 'first launch (the baked first screen)');
  if (f.platform === 'web') return;
  // Opened again: the first screen comes from the frame cache the first launch wrote.
  await open(f);
  await check(f, 'relaunch (the frame cache)');
});
