import { expect, test } from 'e2e';

// One flow, two targets: open the Octane screen, tap the counter, check the label, and keep a
// screenshot baseline per target (counter-1-web-darwin.png / counter-1-ios-darwin.png).
// cross-compare.ts then compares the two targets' images with each other.

test('counter on web', { platforms: ['web'] }, async ({ app, screen }) => {
  await app.open('/');
  await expect(screen.getByRole('button', 'Count: 0')).toBeVisible();
  await expect(screen).toHaveScreenshot('counter-0.png', { maxDiffPixelRatio: 0.001 });
  await screen.getByRole('button', 'Count: 0').tap();
  await expect(screen.getByText('Count: 1')).toBeVisible();
  await expect(screen).toHaveScreenshot('counter-1.png', { maxDiffPixelRatio: 0.001 });
});

test('counter on iOS (brownfield, UIKit)', { platforms: ['ios'] }, async ({ device, screen }) => {
  await device.openApp('com.bakenative.examples.brownfield', {
    relaunch: true,
    launchArguments: ['-BakeE2EOpen', 'octane/app'],
  });
  await expect(screen.getByText('Count: 0')).toBeVisible();
  // Capture the application content without the simulator's status and navigation bars.
  const content = screen.getByRole('scroll-view').first();
  await expect(content).toHaveScreenshot('counter-0.png', { maxDiffPixelRatio: 0.001, timeout: 30000 });
  await screen.getByText('Count: 0').tap();
  await expect(screen.getByText('Count: 1')).toBeVisible();
  await expect(content).toHaveScreenshot('counter-1.png', { maxDiffPixelRatio: 0.001, timeout: 30000 });
});

// Windows (e2e.windows.config.ts): the debug standalone exe through our engine server, once per
// tree / input mode. The screenshot is PrintWindow of the view (counter-1-<target>-win32.png).
test('counter on Windows', { platforms: ['windows', 'windows-uia', 'windows-core-input'] }, async ({ app, screen }) => {
  await app.open();
  await expect(screen.getByRole('button', 'Count: 0')).toBeVisible();
  await screen.getByRole('button', 'Count: 0').tap();
  await expect(screen.getByText('Count: 1')).toBeVisible();
  await expect(screen).toHaveScreenshot('counter-1.png', { maxDiffPixelRatio: 0.001 });
});
