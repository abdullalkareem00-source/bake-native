import { expect, test } from 'e2e';

// tests/safe-area: "Read insets" reads the four insets in JS, from the `--safe-*` custom
// properties (env(safe-area-inset-*) on :root) through getComputedStyle(ref).getPropertyValue,
// and the padding of a probe box whose CSS uses the same env() values. The app shows both:
// `js <top right bottom left> css <top right bottom left> same|different`. Before native targets
// answered custom properties, the handle turned `--safe-top` into `-SafeTop` and the core threw
// E_UNSUPPORTED, so the readout never appeared on iOS.

const BUNDLE = 'com.bakenative.examples.brownfield';
const READOUT = /^js (\S+) (\S+) (\S+) (\S+) css (\S+) (\S+) (\S+) (\S+) (same|different)$/;

async function readInsets(screen: any): Promise<{ js: number[]; css: number[]; same: string }> {
  await screen.getByRole('button', 'Read insets').tap();
  const text = await screen.getByText(READOUT).textContent();
  const m = READOUT.exec(text ?? '');
  expect(m, `readout: ${text}`).not.toBeNull();
  return { js: m!.slice(1, 5).map(Number), css: m!.slice(5, 9).map(Number), same: m![9] };
}

test('safe-area insets read in JS (Chromium)', { platforms: ['web'] }, async ({ app, screen }) => {
  await app.open('/');
  const insets = await readInsets(screen);
  // A desktop browser has no safe area: every inset is 0, in JS as in CSS.
  expect(insets).toEqual({ js: [0, 0, 0, 0], css: [0, 0, 0, 0], same: 'same' });
});

test('safe-area insets read in JS (iOS, edge to edge)', { platforms: ['ios'] }, async ({ device, screen }: any) => {
  await device.openApp(BUNDLE, {
    relaunch: true,
    launchArguments: ['-BakeE2EOpen', 'safe-area', '-AppleLanguages', '(en)'],
  });
  const insets = await readInsets(screen);
  expect(insets.js).toEqual(insets.css);
  expect(insets.same).toBe('same');
  // Portrait, drawn under the status bar and above the home indicator: top and bottom are covered.
  expect(insets.js[0]).toBeGreaterThan(0);
  expect(insets.js[2]).toBeGreaterThan(0);
});
