import { expect, test } from 'e2e';

// React's onChange of a text field and a textarea (tests/text-onchange/react,
// e2e.text-onchange.config.ts). On native hosts it once ran only when the field committed (Return
// or blur): the mirror lines stayed empty while typing. As in React DOM it runs on every edit.
// The web (React DOM) is the reference.

type Fixtures = { app: any; platform: string; screen: any };

test('typing into a controlled field and textarea updates their mirrors without Return', async ({
  app,
  platform,
  screen,
}: Fixtures) => {
  await app.open(platform === 'web' ? '/' : undefined);
  const field = screen.getByRole('textbox', 'Name');
  await expect(field).toBeVisible();
  await field.tap();
  await field.pressSequentially('abc');
  await expect(screen.getByText('field: abc')).toBeVisible();
  await expect(field).toHaveValue('abc');
  const area = screen.getByRole('textbox', 'Notes');
  await area.tap();
  await area.pressSequentially('note');
  await expect(screen.getByText('area: note')).toBeVisible();
});

test.describe('change listener on a text field ref', () => {
  test('receives no change while the user is typing', async ({ app, platform, screen }: Fixtures) => {
    await app.open(platform === 'web' ? '/' : undefined);
    const field = screen.getByRole('textbox', 'Name');
    await field.tap();
    await field.pressSequentially('abc');
    await screen.getByText('field: abc').waitFor();

    await expect(screen.getByText('Committed names: none')).toBeVisible();
  });

  test('receives the edited value on Return', async ({ app, platform, screen }: Fixtures) => {
    await app.open(platform === 'web' ? '/' : undefined);
    const field = screen.getByRole('textbox', 'Name');
    await field.tap();
    await field.pressSequentially('abc');
    await field.press('Enter');

    await expect(screen.getByText('Committed names: abc')).toBeVisible();
  });

  test('receives the edited value when focus leaves the field', async ({ app, platform, screen }: Fixtures) => {
    await app.open(platform === 'web' ? '/' : undefined);
    const field = screen.getByRole('textbox', 'Name');
    await field.tap();
    await field.pressSequentially('abc');
    await screen.getByRole('textbox', 'Notes').tap();

    await expect(screen.getByText('Committed names: abc')).toBeVisible();
  });
});
