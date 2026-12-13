import { BUNDLES } from '@bake-native/testing/targets';
import { expect, test } from 'e2e';
import { type Fixtures, scenarioTags } from '../scenarios';

for (const [renderer, id, landmark] of [
  ['React', 'react-shadcn', 'Edit summary'],
  ['Octane', 'shadcn', 'Notifications'],
] as const) {
  test(
    `Catalog opens UI components → shadcn/ui → ${renderer}`,
    { platforms: ['ios', 'android'], tags: scenarioTags(id), timeout: 60000 },
    async ({ device, platform, screen }: Fixtures) => {
      await device.openApp(platform === 'ios' ? BUNDLES.iosBrownfield : BUNDLES.androidBrownfield, { relaunch: true });
      await screen
        .getByText(/^UI components\b/)
        .first()
        .tap();
      await screen
        .getByText(/^shadcn\/ui/)
        .first()
        .tap();
      await expect(screen.getByText(/^React\b/).first()).toBeVisible();
      await expect(screen.getByText(/^Octane\b/).first()).toBeVisible();
      await screen
        .getByText(new RegExp('^' + renderer + '\\b'))
        .first()
        .tap();
      await expect(screen.getByText(landmark).first()).toBeVisible();
    },
  );
}
