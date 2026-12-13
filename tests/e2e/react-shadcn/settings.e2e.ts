import { expect, test } from 'e2e';

test('the shadcn confirmation updates the setting and restores focus', async ({ app, browser, screen }) => {
  await app.open('/');
  const edit = screen.getByRole('button', 'Edit summary');
  const title = screen.getByRole('heading', { name: 'Pause weekly summary?' });
  await expect(screen.getByText('Enabled')).toBeVisible();
  await edit.tap();
  await expect(title).toBeVisible();
  const dialogLayout = await browser.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return null;
    const rect = dialog.getBoundingClientRect();
    return {
      position: getComputedStyle(dialog).position,
      centerX: rect.left + rect.width / 2,
      centerY: rect.top + rect.height / 2,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    };
  });
  expect(dialogLayout?.position).toBe('fixed');
  expect(Math.abs(dialogLayout!.centerX - dialogLayout!.viewportWidth / 2)).toBeLessThanOrEqual(8);
  expect(Math.abs(dialogLayout!.centerY - dialogLayout!.viewportHeight / 2)).toBeLessThanOrEqual(40);
  await screen.getByRole('button', 'Cancel').press('Escape');
  await expect(title).toBeHidden();
  await expect(edit).toBeFocused();
  await expect(screen.getByText('Enabled')).toBeVisible();
  await edit.tap();
  await screen.getByRole('button', 'Pause summary').tap();
  await expect(title).toBeHidden();
  await expect(screen.getByText('Paused')).toBeVisible();
  await expect(edit).toBeFocused();
});
