import { expect, test } from 'e2e';

// tests/web-crypto: crypto.randomUUID() returns RFC 4122 version 4 UUIDs and
// crypto.getRandomValues() fills integer arrays from the OS random source, with the web's errors
// (QuotaExceededError above 65536 bytes, TypeMismatchError for a float array, TypeError for a
// non-view), as in Chromium. Before the native runtime had them, `crypto` failed the native build
// (global-crypto), so the fixture did not build for iOS.

const BUNDLE = 'com.bakenative.examples.brownfield';
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function randomValues(screen: any) {
  await screen.getByRole('button', 'Generate').tap();
  await expect(screen.getByText(UUID_V4)).toBeVisible();
  await expect(screen.getByText('200 v4, 200 unique')).toBeVisible();
  // 64 random 32-bit words: a repeat is a 1 in 10^6 event.
  await expect(screen.getByText('64 distinct words')).toBeVisible();
  await expect(screen.getByText('guards 0000')).toBeVisible();
  await expect(screen.getByText('none QuotaExceededError TypeMismatchError TypeError')).toBeVisible();
}

test('crypto random values (Chromium)', { platforms: ['web'] }, async ({ app, screen }) => {
  await app.open('/');
  await randomValues(screen);
});

test('crypto random values (iOS)', { platforms: ['ios'] }, async ({ device, screen }: any) => {
  await device.openApp(BUNDLE, {
    relaunch: true,
    launchArguments: ['-BakeE2EOpen', 'web-crypto', '-AppleLanguages', '(en)'],
  });
  await randomValues(screen);
});
