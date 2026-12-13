import { expect, test } from 'e2e';

// event.currentTarget on every host (e2e.event-current-target.config.ts): the React app
// tests/event-current-target/react checks each event in its handler and shows "<name> ok" when
// currentTarget was the element whose handler ran (the target itself, or the ancestor a focus or
// key event reached) and null once dispatch was over. Each test acts as a user would and reads
// the check from the screen. The web is React DOM in Chromium, the reference. A native `submit` is
// a text field's commit (Return) when it has no onChange: there is no such event on the web.
// The macOS engine fills only: its tap is a core-side click, which neither toggles the native
// checkbox nor moves focus, and select, scroll and keys are not among its actions.
// tests/event-current-target/event-current-target.test.ts checks the same app headless.

type Fixtures = { app: any; platform: string; screen: any };

/** Opens the app with its checks at "-" (iOS and Android: the target's launch opens the catalog
 *  row, e2e.event-current-target.config.ts). */
async function open({ app, platform, screen }: Fixtures) {
  await app.open(platform === 'web' ? '/' : undefined);
  await expect(screen.getByText(/^input -$/)).toBeVisible();
}

/** The check line `<name> ok`. Read by its text: on Android the text is a child of the
 *  testId's node, so the node's own text is empty. */
const ok = (screen: any, name: string) => screen.getByText(new RegExp(`^${name} ok$`));

/** Hides Android's soft keyboard, which a field's key or commit leaves up over the checks below
 *  the fields (the Samsung keyboard on a phone), so the next check reads a line it covered. */
async function keyboardDown({ device, platform }: { device: any; platform: string }) {
  if (platform === 'android') await device.dismissKeyboard();
}

test('input: the field is currentTarget while its onInput runs', async ({ app, platform, screen }: Fixtures) => {
  await open({ app, platform, screen });
  await screen.getByTestId('field').fill('abc');
  await expect(ok(screen, 'input')).toBeVisible();
});

test(
  'change: the checkbox is currentTarget while its onChange runs',
  { platforms: ['web', 'ios', 'android', 'windows'] },
  async ({ app, platform, screen }: Fixtures) => {
    await open({ app, platform, screen });
    await screen.getByTestId('check').tap();
    await expect(ok(screen, 'change')).toBeVisible();
  },
);

test(
  'change: the select is currentTarget while its onChange runs',
  { platforms: ['web', 'ios', 'android', 'windows'] },
  async ({ app, platform, screen }: Fixtures) => {
    await open({ app, platform, screen });
    // Only the web selects an option directly: elsewhere the select opens the platform's menu and
    // the option is tapped.
    if (platform === 'web') await screen.getByTestId('select').selectOption('Banana');
    else {
      await screen.getByTestId('select').tap();
      await screen.getByText('Banana').tap();
    }
    await expect(ok(screen, 'select')).toBeVisible();
  },
);

test(
  'scroll: the scrolled list is currentTarget while its onScroll runs',
  { platforms: ['web', 'ios', 'android', 'windows'] },
  async ({ app, platform, screen }: Fixtures) => {
    await open({ app, platform, screen });
    // The Windows engine scrolls a row into view (it has no scrollTo).
    if (platform === 'windows') await screen.getByText('Row 12').scrollIntoView();
    else await screen.getByTestId('list').scrollTo('bottom');
    await expect(ok(screen, 'scroll')).toBeVisible();
  },
);

test(
  'focus: the field sees itself as currentTarget, the form sees itself with the field as target',
  { platforms: ['web', 'ios', 'android', 'windows'] },
  async ({ app, platform, screen }: Fixtures) => {
    await open({ app, platform, screen });
    await screen.getByTestId('field').tap();
    await expect(ok(screen, 'focus')).toBeVisible();
    await expect(ok(screen, 'focus-parent')).toBeVisible();
  },
);

test(
  'keydown: the field sees itself as currentTarget, the form sees itself with the field as target',
  { platforms: ['web', 'ios', 'android', 'windows'] },
  async ({ app, device, platform, screen }: Fixtures & { device: any }) => {
    await open({ app, platform, screen });
    // Enter: an on-screen keyboard's letters send no key events on iOS and Android, Return does.
    await screen.getByTestId('field').press('Enter');
    await expect(ok(screen, 'key')).toBeVisible();
    await keyboardDown({ device, platform });
    await expect(ok(screen, 'key-parent')).toBeVisible();
  },
);

test(
  'submit: a native field is currentTarget while its onSubmit runs',
  { platforms: ['ios', 'android', 'windows'] },
  async ({ app, device, platform, screen }: Fixtures & { device: any }) => {
    await open({ app, platform, screen });
    await screen.getByTestId('commit').fill('sent');
    await screen.getByTestId('commit').press('Enter');
    await keyboardDown({ device, platform });
    await expect(ok(screen, 'submit')).toBeVisible();
  },
);
