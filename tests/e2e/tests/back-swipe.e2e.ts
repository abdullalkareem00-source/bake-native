import { readFileSync } from 'node:fs';
import { expect, test } from 'e2e';
import type { App, Screen } from 'e2e';
import { PNG } from 'pngjs';
import { iosAction } from '../ios-target';

// The system back swipes over an Octane screen pushed on a UINavigationController
// (examples/ios-brownfield, its "Inner scroll" screen: tests/scroll, a horizontal card strip).
//
// - The app's default (iOS 26 and later): only the edge swipe pops. The content swipe
//   (`interactiveContentPopGestureRecognizer`, a swipe anywhere in the content) is off.
// - Developer settings > "Full-width back swipe" turns the content swipe back on. The framework
//   (BakeBackSwipeGuard, native/uikit/Sources/BakeSupport.swift) still keeps it off horizontal content:
//   a swipe that starts on the strip scrolls the strip, even at the strip's start, and never pops.
//   Elsewhere the content swipe pops, as the system does.
// - The edge swipe pops with the content swipe off.
//
// The strip is one accessibility node whatever its offset, so whether it scrolled is read from
// screenshot pixels inside its box. The edge swipe is agent-device's `gesture swipe right-edge`
// (named by its motion: from the left screen edge to 85% of the width, at mid height, as a touch
// the simulator reports as starting on the edge); a coordinate swipe from x = 0 reaches neither
// back swipe, not even on a UIKit screen.

const settle = () => new Promise((r) => setTimeout(r, 1000));

async function openInnerScroll(screen: Screen) {
  // The catalog row (below the fold on a phone).
  const row = screen.getByText('Inner scroll', { exact: true }).first();
  await screen.scrollUntilVisible(row, { direction: 'down' });
  await row.tap();
  await expect(screen.getByTestId('strip')).toBeVisible();
}

/** The catalog is back on screen (its gear button), or not. */
async function expectCatalog(screen: Screen, shown: boolean) {
  await settle();
  const gear = screen.getByTestId('dev-settings');
  if (shown) await expect(gear).toBeVisible();
  else {
    await expect(gear).toHaveCount(0);
    await expect(screen.getByTestId('strip')).toBeVisible();
  }
}

/** Developer settings > "Full-width back swipe" (a UISwitch). */
async function setFullWidth(screen: Screen, on: boolean) {
  await screen.getByTestId('dev-settings').tap();
  const toggle = screen.getByTestId('full-width-back-swipe');
  await expect(toggle).toBeVisible();
  if (on) await toggle.check();
  else await toggle.uncheck();
  await screen.getByRole('button', 'Done').tap();
  await settle();
}

/** The leading-edge back swipe, on the session the run's mobile engine holds; its output. */
function edgeSwipe(): string {
  return iosAction(['gesture', 'swipe', 'right-edge']).trim();
}

/** The y of the page's header row (plain text, nothing on it moves sideways). */
async function headerY(screen: Screen) {
  const box = (await screen.getByText('list scrollTop 0').boundingBox())!;
  return box.y + box.height / 2;
}

type Box = { x: number; y: number; width: number; height: number };

/** The strip's box (viewport points). */
async function stripBox(screen: Screen): Promise<Box> {
  return (await screen.getByTestId('strip').boundingBox())!;
}

/** The strip's pixels from a screenshot (the viewport is the screen width). */
async function stripPixels(app: App, screen: Screen, box: Box): Promise<{ w: number; h: number; data: Buffer }> {
  const png = PNG.sync.read(readFileSync(await app.screenshot('strip')));
  const nav = (await screen.getByRole('navigation').first().boundingBox())!;
  const k = png.width / nav.width;
  // Inset a few points: the box edge antialiases.
  const x0 = Math.round((box.x + 4) * k),
    y0 = Math.round((box.y + 4) * k);
  const w = Math.round((box.width - 8) * k),
    h = Math.round((box.height - 8) * k);
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    png.data.copy(data, y * w * 4, ((y0 + y) * png.width + x0) * 4, ((y0 + y) * png.width + x0 + w) * 4);
  return { w, h, data };
}

/** Share of the strip's pixels that differ (any channel by more than 24). */
function changed(a: { data: Buffer }, b: { data: Buffer }): number {
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (
      Math.abs(a.data[i] - b.data[i]) > 24 ||
      Math.abs(a.data[i + 1] - b.data[i + 1]) > 24 ||
      Math.abs(a.data[i + 2] - b.data[i + 2]) > 24
    )
      n++;
  }
  return n / (a.data.length / 4);
}

test('back swipe: edge only by default, never on the strip (iOS)', { platforms: ['ios'] }, async ({ app, screen }) => {
  await app.open();
  // The default, also after an earlier run that stopped with the setting on.
  await setFullWidth(screen, false);
  await openInnerScroll(screen);
  const titleY = await headerY(screen);

  // A swipe across the middle of the screen (on the header row): not a back swipe by default.
  await screen.swipe({ from: { x: 120, y: titleY }, to: { x: 390, y: titleY }, duration: 250 });
  await expectCatalog(screen, false);

  // On the strip: it scrolls.
  const box = await stripBox(screen);
  const y = box.y + box.height / 2;
  const start = await stripPixels(app, screen, box);
  await screen.swipe({ from: { x: 300, y }, to: { x: 60, y }, duration: 300 });
  await settle();
  expect(changed(start, await stripPixels(app, screen, box))).toBeGreaterThan(0.05);

  // The edge swipe pops.
  edgeSwipe();
  await expectCatalog(screen, true);
});

test(
  'back swipe: full width on, horizontal content keeps its swipe (iOS)',
  { platforms: ['ios'] },
  async ({ app, screen }) => {
    await app.open();
    await setFullWidth(screen, true);
    try {
      await openInnerScroll(screen);
      const box = await stripBox(screen);
      const y = box.y + box.height / 2;
      const start = await stripPixels(app, screen, box);

      // The strip at its start: a rightward swipe on it pops nothing (the strip bounces back).
      await screen.swipe({ from: { x: 120, y }, to: { x: 390, y }, duration: 250 });
      await expectCatalog(screen, false);
      expect(changed(start, await stripPixels(app, screen, box))).toBeLessThan(0.01);

      // Scrolled, then back: the strip moves both ways and the screen stays.
      await screen.swipe({ from: { x: 300, y }, to: { x: 60, y }, duration: 300 });
      await settle();
      const scrolled = await stripPixels(app, screen, box);
      expect(changed(start, scrolled)).toBeGreaterThan(0.05);
      await screen.swipe({ from: { x: 60, y }, to: { x: 300, y }, duration: 300 });
      await expectCatalog(screen, false);
      expect(changed(scrolled, await stripPixels(app, screen, box))).toBeGreaterThan(0.05);

      // Anywhere else the content swipe is the system's: it pops.
      const hy = await headerY(screen);
      await screen.swipe({ from: { x: 120, y: hy }, to: { x: 390, y: hy }, duration: 250 });
      await expectCatalog(screen, true);
    } finally {
      // UserDefaults outlive the run: back to the default (the catalog is on screen by now, or the
      // test failed with the Inner scroll screen open: go back first).
      if ((await screen.getByTestId('dev-settings').count()) === 0) {
        try {
          edgeSwipe();
        } catch {
          /* reported by the failure above */
        }
        await settle();
      }
      await setFullWidth(screen, false);
    }
  },
);
