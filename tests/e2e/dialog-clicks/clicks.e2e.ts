import { expect, test } from 'e2e';

// tests/dialog-clicks (e2e.dialog-clicks.config.ts): a Radix alert dialog whose card is centered
// by `transform: translate(-50%, -50%)`, as shadcn/ui draws it. Chromium is the reference: a
// click where a button of the card is drawn runs its handler, and the overlay keeps a click from
// the page button under it. On macOS each tap takes the host's own pointer path (AppKit's hit
// test of the views, then their mouse handling); its hit test once took the views where their
// layout put them, before the transform, so no button of the card took a click.

type Fixtures = { app: any; platform: string; screen: any };

const log = (screen: any, entries: string) => screen.getByText(`Log: ${entries}`);

test('the buttons of an open alert dialog run their handlers, and its overlay keeps clicks from the page', async ({
  app,
  platform,
  screen,
}: Fixtures) => {
  await app.open(platform === 'web' ? '/' : undefined);
  await expect(log(screen, 'empty')).toBeVisible();
  // Where the page button "Behind" is, before the dialog hides the page from assistive technology.
  const behind = await screen.getByRole('button', 'Behind').boundingBox();
  await screen.getByRole('button', 'Delete file').tap();
  await expect(screen.getByText('Delete the file?')).toBeVisible();

  // The overlay is over "Behind": the click is the overlay's, and the dialog stays open.
  await screen.tapAt({ x: behind.x + behind.width / 2, y: behind.y + behind.height / 2 });
  await screen.getByRole('button', 'Plain button').tap();
  await expect(log(screen, 'opened, plain')).toBeVisible();
  await expect(screen.getByText('Behind pressed 0')).toBeVisible();

  await screen.getByRole('button', 'Cancel').tap();
  await expect(log(screen, 'opened, plain, cancel, closed')).toBeVisible();
  await expect(screen.getByText('Delete the file?')).toBeHidden();

  await screen.getByRole('button', 'Delete file').tap();
  await screen.getByRole('button', 'Continue').tap();
  await expect(log(screen, 'opened, plain, cancel, closed, opened, action, closed')).toBeVisible();
  await expect(screen.getByText('Delete the file?')).toBeHidden();
});
