import { expect, test } from 'e2e';
import { type Fixtures, openScenario, scenarioTags } from '../scenarios.ts';
import { expectRaisedOverlay, overlayPosition } from './overlay.ts';

for (const id of ['universal-ui', 'universal-ui-react'] as const) {
  test(
    `${id}: BottomSheet lifts the name field and Done above the keyboard and restores on reopen`,
    { tags: [...scenarioTags(id), 'input', 'a11y'], timeout: 180000 },
    async ({ app, device, platform, screen }: Fixtures) => {
      await openScenario({ app, device, platform }, id);
      const edit = screen.getByRole('button', 'Edit name');
      const field = screen.getByRole('textbox', 'Display name');
      const done = screen.getByRole('button', 'Done');
      await edit.tap();
      await expect(field).toHaveValue('Ada', { timeout: 15000 });
      if (platform === 'web') await expect(screen.getByRole('dialog', 'Edit name')).toBeVisible();
      else await expect.poll(() => device!.isKeyboardShown(), { timeout: 15000 }).toBe(false);
      const before = await overlayPosition(field, done);
      await field.tap();
      if (platform === 'web') await expect(field).toBeFocused();
      else await expect.poll(() => device!.isKeyboardShown(), { timeout: 15000 }).toBe(true);
      await field.fill('Seoul');
      await expect(field).toHaveValue('Seoul');
      if (platform !== 'web') await expectRaisedOverlay(device!, field, done, before);
      await done.tap();
      await expect(done).toBeHidden();
      if (platform === 'web') await expect(edit).toBeFocused();
      else await expect.poll(() => device!.isKeyboardShown(), { timeout: 15000 }).toBe(false);
      await edit.tap();
      await expect(field).toHaveValue('Seoul', { timeout: 15000 });
      await expect.poll(() => overlayPosition(field, done), { timeout: 15000 }).toEqual(before);
      if (platform === 'web') await field.press('Escape');
      else if (platform === 'android') await device!.back();
      else await done.tap();
      await expect(done).toBeHidden();
      if (platform === 'web') await expect(edit).toBeFocused();
    },
  );
}
