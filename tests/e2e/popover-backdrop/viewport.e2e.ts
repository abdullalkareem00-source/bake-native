import { test } from 'e2e';
import { expectDialogScrim, shot } from '../scrim-coverage';

test.describe('top-layer backdrop under a transform', () => {
  test('dims the whole viewport (Chromium)', { platforms: ['web'] }, async ({ app, screen }) => {
    await app.open('/');
    await screen.getByRole('button', 'Open viewport dialog').tap();
    await screen.getByText('Viewport dialog is open').waitFor();

    expectDialogScrim(await shot(app, 'viewport-dialog', { width: 402, height: 874 }), 'Chromium');
  });

  test('dims the whole viewport (iOS)', { platforms: ['ios'] }, async ({ app, device, screen }) => {
    await device.setAppearance('light');
    await device.openApp('com.bakenative.examples.brownfield', {
      relaunch: true,
      launchArguments: ['-BakeE2EOpen', 'popover-backdrop', '-AppleLanguages', '(en)'],
    });
    await screen.getByRole('button', 'Open viewport dialog').tap();
    await screen.getByText('Viewport dialog is open').waitFor();

    expectDialogScrim(await shot(app, 'viewport-dialog', await device.viewport()), 'iOS');
  });
});
