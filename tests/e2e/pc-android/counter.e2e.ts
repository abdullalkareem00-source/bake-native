import { expect, test } from 'e2e';

// The counter (examples/app, the demo's default bundle) on the PC's emulator: open, find the
// button in the accessibility snapshot, tap it, check the label, keep a screenshot. Each step is
// timed so a remote run can be compared with a local one.
const time = async <T>(step: string, f: () => Promise<T>): Promise<T> => {
  const t0 = performance.now();
  try {
    return await f();
  } finally {
    console.log(`[pc-android] ${step} ${(performance.now() - t0).toFixed(0)} ms`);
  }
};

test('counter on the PC emulator', { platforms: ['android'] }, async ({ app, screen }) => {
  await time('open', () => app.open());
  await time('snapshot', () => expect(screen.getByText('Count: 0')).toBeVisible());
  await time('tap', () => screen.getByText('Count: 0').tap());
  await time('snapshot-after-tap', () => expect(screen.getByText('Count: 1')).toBeVisible());
  await time('screenshot', () => expect(screen).toHaveScreenshot('pc-counter-1.png', { maxDiffPixelRatio: 0.001 }));
});
