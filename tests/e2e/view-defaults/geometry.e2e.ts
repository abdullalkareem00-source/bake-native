import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { expect, test } from 'e2e';
import { createAdb } from '@bake-native/testing/adb';

// React View and Text with class rules (tests/view-defaults/app, e2e.view-defaults.config.ts):
// a class that sets a property the primitives give a default wins over that default, as a class
// wins over a browser's defaults, and a property no class sets keeps the default. Each View or
// Text is checked against the same class on a div or span, on the web (Chromium, the reference),
// iOS and Android: boxes from layout, the border from the screen's pixels, aria-hidden from the
// accessibility tree.

type Fixtures = { app: any; platform: string; screen: any };
type Box = { x: number; y: number; width: number; height: number };

/** Opens the app: the page on the web, the Brownfield app's React row on a device (its launch
 *  opens the row, e2e.view-defaults.config.ts). */
async function open({ app, platform, screen }: Fixtures) {
  await app.open(platform === 'web' ? '/' : undefined);
  await expect(screen.getByTestId('view-stage-label')).toBeVisible();
}

let androidDensity: number | undefined;
/** Layout units per CSS px: Android's boxes are device pixels (the display density, dpi / 160),
 *  the web's and iOS's are CSS px and points. */
async function unit(platform: string): Promise<number> {
  if (platform !== 'android') return 1;
  if (androidDensity === undefined) {
    const out = await createAdb({
      serial: process.env.E2E_ANDROID_SERIAL!,
      server: process.env.E2E_ADB_SERVER_SOCKET || undefined,
    }).shell('wm density');
    // "Physical density: 450", then "Override density: ..." when one is set (it wins).
    const dpi = Number([...out.matchAll(/density:\s*(\d+)/g)].at(-1)?.[1]);
    if (!dpi) throw new Error(`wm density: ${out}`);
    androidDensity = dpi / 160;
  }
  return androidDensity;
}

/** `testid`'s box in CSS px. */
async function box(screen: any, platform: string, testid: string): Promise<Box> {
  const b = await screen.getByTestId(testid).boundingBox();
  if (!b) throw new Error(`${testid} has no box`);
  const u = await unit(platform);
  return { x: b.x / u, y: b.y / u, width: b.width / u, height: b.height / u };
}

/** The red squares on the screen (the pins' 2px borders), top to bottom, in screenshot pixels:
 *  the bounding box of each connected run of red pixels. */
async function redSquares(app: any): Promise<Box[]> {
  const png = PNG.sync.read(readFileSync(await app.screenshot('view-defaults')));
  const { width, height, data } = png;
  const red = (i: number) => data[i * 4] > 200 && data[i * 4 + 1] < 80 && data[i * 4 + 2] < 80;
  const seen = new Uint8Array(width * height);
  const found: Box[] = [];
  for (let start = 0; start < width * height; start++) {
    if (seen[start] || !red(start)) continue;
    let x0 = width,
      y0 = height,
      x1 = 0,
      y1 = 0,
      count = 0;
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % width,
        y = (i - x) / width;
      count++;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (const j of [i - 1, i + 1, i - width, i + width]) {
        if (j >= 0 && j < width * height && !seen[j] && Math.abs((j % width) - x) <= 1 && red(j)) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
    if (count >= 16) found.push({ x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 });
  }
  return found.sort((a, b) => a.y - b.y);
}

// .pin sets position, left, top, size and border, not box-sizing: the View keeps React Native's
// border-box (its 20px include the border), the div the web's content-box (20px + 2 × 2px).
// Each stage starts with a "pin" label at its top left; the drawn borders are found in the
// screen's pixels. Screenshot pixels per CSS px: on Android the display density (the screenshot
// is at device resolution, as the boxes are), elsewhere the div's border (24px, the reference),
// which lands on whole pixels at an integer scale. At a fractional density (2.8125) a border
// snaps to whole device pixels, so a drawn edge may be off by up to two device pixels.
test('a class on a View wins over its position and border defaults, as on a div', async ({
  app,
  platform,
  screen,
}: Fixtures) => {
  await open({ app, platform, screen });
  const squares = await redSquares(app);
  expect(squares.length, 'a red border around each pin: the View and the div').toBe(2);
  const [view, div] = squares;
  const scale = platform === 'android' ? await unit(platform) : div.width / 24;
  // Android: two device pixels of snapping; elsewhere the rounding to whole CSS px.
  const slack = platform === 'android' ? 2 / scale : 0.5;
  const expectPlaced = async (square: Box, label: string, want: Box) => {
    const origin = await box(screen, platform, label);
    const got = {
      x: square.x / scale - origin.x,
      y: square.y / scale - origin.y,
      width: square.width / scale,
      height: square.height / scale,
    };
    const shown = Object.fromEntries(Object.entries(got).map(([k, v]) => [k, Math.round(v * 100) / 100]));
    const off = (Object.keys(want) as (keyof Box)[]).filter((k) => Math.abs(got[k] - want[k]) > slack);
    expect(off, `${label}: ${JSON.stringify(shown)} vs ${JSON.stringify(want)} (CSS px, ±${slack.toFixed(2)})`).toEqual(
      [],
    );
  };
  await expectPlaced(div, 'div-stage-label', { x: 10, y: 10, width: 24, height: 24 });
  await expectPlaced(view, 'view-stage-label', { x: 10, y: 10, width: 20, height: 20 });
});

test('a class on a View sets its flex direction; without one a View stays a column', async ({
  app,
  platform,
  screen,
}: Fixtures) => {
  await open({ app, platform, screen });
  // Each 30px cell holds a label at its top left: the labels' offsets are the cells'.
  const step = async (prefix: string) => {
    const [a, b] = [await box(screen, platform, prefix + '-1'), await box(screen, platform, prefix + '-2')];
    return { across: Math.round(b.x - a.x), down: Math.round(b.y - a.y) };
  };
  // .row: side by side, 30px + the 4px gap apart, as on the div.
  expect(await step('div-row')).toEqual({ across: 34, down: 0 });
  expect(await step('view-row')).toEqual({ across: 34, down: 0 });
  // No class: the View's column default stacks them.
  expect(await step('view-plain')).toEqual({ across: 0, down: 30 });
});

test('a class on a Text sets its font size and white-space, as on a span', async ({
  app,
  platform,
  screen,
}: Fixtures) => {
  await open({ app, platform, screen });
  const text = await box(screen, platform, 'text-label');
  const span = await box(screen, platform, 'span-label');
  // .label keeps the text on one 24px line (nowrap) in its 120px box; the Text's default
  // (pre-wrap) would wrap it onto more lines. (A span's box is its font's content area, about a
  // line.)
  for (const b of [text, span]) {
    expect(b.height).toBeGreaterThan(18);
    expect(b.height).toBeLessThan(30);
  }
});

test(
  'the computed values of View and Text are the class values (web)',
  { platforms: ['web'] },
  async ({ app, browser, screen }: { app: any; browser: any; screen: any }) => {
    await app.open('/');
    await expect(screen.getByTestId('view-stage-label')).toBeVisible();
    const style = await browser.evaluate(
      (ids: string[]) =>
        ids.map((id) => {
          const s = getComputedStyle(document.querySelector(`[data-testid="${id}"]`)!);
          return [
            s.position,
            `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`,
            s.flexDirection,
            s.fontSize,
            s.whiteSpace,
          ];
        }),
      ['view-pin', 'view-row', 'text-label'],
    );
    expect(style[0].slice(0, 2)).toEqual(['absolute', '2px solid rgb(255, 0, 0)']);
    expect(style[1][2]).toBe('row');
    expect(style[2].slice(3)).toEqual(['20px', 'nowrap']);
  },
);

test('a View with aria-hidden takes its subtree out of the accessibility tree', async ({
  app,
  platform,
  screen,
}: Fixtures) => {
  await open({ app, platform, screen });
  await expect(screen.getByRole('button', 'Visible action')).toHaveCount(1);
  await expect(screen.getByRole('button', 'Hidden action')).toHaveCount(0);
});
