import { expect, test } from 'e2e';
import { BUNDLES } from '@bake-native/testing/targets';

test(
  'a Universal UI Picker outside Host opens its native menu and commits a selection',
  { platforms: ['ios'] },
  async ({ device, screen }) => {
    await device.openApp(BUNDLES.iosBrownfield, { relaunch: true, launchArguments: ['-BakeE2EOpen', 'controls'] });
    const picker = screen.getByRole('button', 'Color theme');
    const darkMode = screen.getByRole('button', 'Dark mode', { exact: true });
    await expect(screen.getByText('Theme setting: system')).toBeVisible();
    await expect(picker).toBeEnabled();
    await expect(darkMode).toHaveCount(0);
    await picker.tap();
    await expect(darkMode).toBeVisible();
    await darkMode.tap();
    await expect(screen.getByText('Theme setting: dark')).toBeVisible();
    await screen.getByRole('button', 'Disable theme picker').tap();
    await expect(picker).toBeDisabled();
    const { x, y, width, height } = await picker.boundingBox();
    await screen.tapAt({ x: x + width / 2, y: y + height / 2 });
    await expect(screen.getByRole('button', 'System', { exact: true })).toHaveCount(0);
  },
);
