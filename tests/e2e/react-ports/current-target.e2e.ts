import { expect, test } from 'e2e';

// The React example ports whose handlers read event.currentTarget (e2e.react-ports.config.ts).
// On native hosts input and scroll events once had no currentTarget: the handler threw, the
// chat stopped drawing rows as it scrolled and typing filtered nothing. Each test uses the screen
// as a person would and checks the result the handler produces. The web (React DOM) is the
// reference; iOS and Android open the Brownfield app's React row by its title.

type Fixtures = { app: any; platform: string; screen: any };

/** Opens the port: its page on the web, its row of the Brownfield home on a device. */
async function openPort({ app, platform, screen }: Fixtures, path: string, title: string) {
  if (platform === 'web') {
    await app.open(path);
    return;
  }
  await app.open();
  const row = screen.getByText(title);
  await screen.scrollUntilVisible(row, { direction: 'down' });
  await row.tap();
}

test('pretext chat: scrolling draws the rows further down', async ({ app, platform, screen }: Fixtures) => {
  await openPort({ app, platform, screen }, '/pretext/', 'Pretext text layout');
  await screen.getByRole('button', '10k chat').tap();
  const chat = screen.getByTestId('chat-scroll');
  await expect(screen.getByTestId('bubble-0')).toBeVisible();
  // The first screen draws at most 96 rows (indexes 0 to 95). A row from index 100 on exists
  // only once onScroll has read event.currentTarget.scrollTop and the list rebound its rows.
  await chat.scrollUntilVisible(screen.getByTestId(/^bubble-[1-9]\d{2,}$/).first(), {
    direction: 'down',
    timeout: 60_000,
  });
  await expect(screen.getByText('heights match')).toBeVisible();
});

/** Types into the filter and checks what the handler gave the list. `dismiss` hides a device's
 *  keyboard first: on Android it covers the filtered row. */
async function filterServices({ app, platform, screen }: Fixtures, dismiss?: () => Promise<void>) {
  await openPort({ app, platform, screen }, '/ui-sdk-showcase/', 'UI SDK dashboard');
  const field = screen.getByRole('textbox', 'Filter services');
  await screen.scrollUntilVisible(field, { direction: 'down' });
  // The Clear button appears once the handler has handed the typed value to the filter.
  await expect(screen.getByRole('button', 'Clear')).toBeHidden();
  await field.pressSequentially('checkout');
  await expect(field).toHaveValue('checkout');
  await expect(screen.getByRole('button', 'Clear')).toBeVisible();
  await dismiss?.();
  await expect(screen.getByRole('button', 'Open checkout-api')).toHaveCount(1);
}

test(
  'UI SDK filter: typing filters the services',
  { platforms: ['web'] },
  async ({ app, platform, screen }: Fixtures) => {
    await filterServices({ app, platform, screen });
  },
);

test(
  'UI SDK filter: typing filters the services (device)',
  { platforms: ['ios', 'android'] },
  async ({ app, platform, screen, device }: Fixtures & { device: any }) => {
    await filterServices({ app, platform, screen }, () => device.dismissKeyboard());
  },
);

test('Norrow search: typing filters the products', async ({ app, platform, screen }: Fixtures) => {
  await openPort({ app, platform, screen }, '/norrow/', 'Norrow shop');
  // The section switcher: tabs on the web, buttons in a device's accessibility tree.
  await screen
    .getByRole('tab', /^Browse$/)
    .or(screen.getByRole('button', /^Browse$/))
    .tap();
  const field = screen.getByRole('searchbox', 'Search products').or(screen.getByRole('textbox', 'Search products'));
  await expect(field).toBeVisible();
  await expect(screen.getByRole('button', 'Everyday bottle, $26')).toHaveCount(1);
  await field.pressSequentially('stool');
  await expect(field).toHaveValue('stool');
  await expect(screen.getByRole('button', 'Compact stool, $176')).toHaveCount(1);
  await expect(screen.getByRole('button', 'Everyday bottle, $26')).toHaveCount(0);
});
