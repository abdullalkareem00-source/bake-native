import { expect, test } from 'e2e';

// tests/heading-button: a button inside a heading (an accordion's trigger in an <h3>) is a button
// that assistive technology finds by its role and presses, as in Chromium. On iOS the heading was
// one static text element that took in the button, so VoiceOver and XCUITest saw no button.

const BUNDLE = 'com.bakenative.examples.brownfield';

async function headingButtonPresses(screen: any) {
  await expect(screen.getByText('Returns are free within 30 days.')).toBeHidden();
  await screen.getByRole('button', 'What is your return policy?').tap();
  await expect(screen.getByText('Returns are free within 30 days.')).toBeVisible();
}

test('a button inside a heading is a button (Chromium)', { platforms: ['web'] }, async ({ app, screen }) => {
  await app.open('/');
  await headingButtonPresses(screen);
});

test('a button inside a heading is a button (iOS)', { platforms: ['ios'] }, async ({ device, screen }: any) => {
  await device.openApp(BUNDLE, {
    relaunch: true,
    launchArguments: ['-BakeE2EOpen', 'heading-button', '-AppleLanguages', '(en)'],
  });
  await headingButtonPresses(screen);
});
