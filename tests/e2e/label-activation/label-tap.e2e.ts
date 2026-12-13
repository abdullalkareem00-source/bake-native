import { expect, test } from 'e2e';

// tests/label-activation: a press on a <label>'s text activates its control, as in Chromium (HTML
// label activation). On native targets the press once did nothing: the core used a label only
// for its control's accessible name, so neither `for` nor a control inside the label helped.

const BUNDLE = 'com.bakenative.examples.brownfield';

async function labelsActivate(screen: any, native = false) {
  // The label's text. On native targets the control it names has the same accessible name.
  const label = (name: string) => (native ? screen.getByRole('text', name) : screen.getByText(name));
  await expect(screen.getByText('Airplane mode off')).toBeVisible();
  await label('Airplane Mode').tap();
  await expect(screen.getByText('Airplane mode on')).toBeVisible();

  await label('Accept terms').tap();
  await expect(screen.getByText('Terms accepted')).toBeVisible();

  await label('Compact').tap();
  await expect(screen.getByText('Density: compact')).toBeVisible();
}

test('a press on a label activates its control (Chromium)', { platforms: ['web'] }, async ({ app, screen }) => {
  await app.open('/');
  await labelsActivate(screen);
});

test('a press on a label activates its control (iOS)', { platforms: ['ios'] }, async ({ device, screen }: any) => {
  await device.openApp(BUNDLE, {
    relaunch: true,
    launchArguments: ['-BakeE2EOpen', 'label-activation', '-AppleLanguages', '(en)'],
  });
  await labelsActivate(screen, true);
});
