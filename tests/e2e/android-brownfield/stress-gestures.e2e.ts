import { expect } from 'e2e';
import { PNG } from 'pngjs';
import { test } from '../android/fixtures.ts';
import { apk, openScreen } from './host.ts';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Find the top scanline of the dark stage, distinct from the page background. */
function stageTop({ width, height, data }: PNG): number | null {
  const center = Math.floor(width / 2);
  for (let y = 40; y < height - 100; y++) {
    let stagePixels = 0;
    for (let x = center - 100; x <= center + 100; x += 2) {
      const i = (y * width + x) * 4;
      if (Math.abs(data[i] - 8) <= 1 && Math.abs(data[i + 1] - 9) <= 1 && Math.abs(data[i + 2] - 14) <= 1)
        stagePixels++;
    }
    if (stagePixels >= 24) return y;
  }
  return null;
}

/** The white dot follows the captured pointer. Near-white grid tiles have a lower green channel. */
function showsTouch({ width, data }: PNG, x: number, from: number, to: number): boolean {
  let white = 0;
  for (let y = Math.min(from, to); y <= Math.max(from, to); y++) {
    for (let k = x - 6; k <= x + 6; k++) {
      const i = (y * width + k) * 4;
      if (data[i] >= 252 && data[i + 1] >= 252 && data[i + 2] >= 252) white++;
    }
  }
  return white >= 12;
}

for (const [label, screenName] of [
  ['Octane', 'stress-views'],
  ['React', 'react/stress-views'],
] as const) {
  test(
    `android brownfield (${label}): Stress Views drag origins preserve stage gestures and page scroll`,
    {
      platforms: ['android'],
      timeout: 600000,
      video: 'off',
    },
    async ({ adb }: any) => {
      await adb.install(apk());
      const priorSize = (await adb.shell('wm size')).match(/Override size: (\d+x\d+)/)?.[1];
      const priorDensity = (await adb.shell('wm density')).match(/Override density: (\d+)/)?.[1];
      const shot = async (): Promise<PNG> => PNG.sync.read(await adb.screencap());
      const visibleTop = (frame: PNG): number => {
        const value = stageTop(frame);
        expect(value, `the packaged ${label} Stress Views stage must be visible`).not.toBeNull();
        return value!;
      };

      try {
        // The short viewport makes page scrolling possible even on a tall phone.
        await adb.display({ size: [448, 840], density: 160 });
        await openScreen(adb, screenName);
        await pause(3500); // The launch transition and the introductory tile motion settle.
        const initial = await shot();
        const x = Math.floor(initial.width / 2);
        const before = visibleTop(initial);

        const from = Math.min(before + 320, initial.height - 96);
        const to = from - 190;
        expect(to - before, 'the entire upward swipe must fit in the visible stage').toBeGreaterThan(20);
        const up = adb.shell(`input touchscreen swipe ${x} ${from} ${x} ${to} 1600`);
        let during: PNG;
        try {
          // Observe the real screen mid-drag, clearing adb swipe startup delay while still in motion.
          await pause(750);
          during = await shot();
        } finally {
          await up;
        }
        await pause(450);
        expect(
          Math.abs(visibleTop(during) - before),
          'the page stays in place during an upward drag on the stage',
        ).toBeLessThanOrEqual(2);
        expect(
          Math.abs(visibleTop(await shot()) - before),
          'the page stays in place after the upward drag',
        ).toBeLessThanOrEqual(2);
        expect(
          showsTouch(during, x, from - 30, to),
          'the stage touch marker follows the drag away from its starting point',
        ).toBe(true);

        // Start in the HUD above the stage. Scrolling must remain usable.
        await adb.shell(`input touchscreen swipe ${x} ${before - 12} ${x} ${before - 72} 700`);
        await pause(500);
        const scrolled = visibleTop(await shot());
        expect(before - scrolled, 'a drag beginning outside the stage scrolls the page').toBeGreaterThan(16);

        // Once the page is off the top, a downward drag would move it if native scrolling won.
        await adb.shell(`input touchscreen swipe ${x} ${scrolled + 130} ${x} ${scrolled + 320} 650`);
        await pause(450);
        expect(
          Math.abs(visibleTop(await shot()) - scrolled),
          'a downward drag beginning on the stage keeps the page in place',
        ).toBeLessThanOrEqual(2);
      } finally {
        await adb.reset();
        if (priorSize) await adb.shell(`wm size ${priorSize}`);
        if (priorDensity) await adb.shell(`wm density ${priorDensity}`);
      }
    },
  );
}
