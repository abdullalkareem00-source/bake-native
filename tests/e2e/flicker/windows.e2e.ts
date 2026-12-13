import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { test } from 'e2e';
import { diffPNG } from './pixels.ts';

// The Windows leg of the flicker gate (e2e.windows.config.ts, target `windows-flicker`, run on
// the PC with `pnpm e2e:pc`): the brownfield host on the examples/app bundle
// (examples/windows `bakenative-flicker`, staged by `node examples/windows/windows.ts --debug --e2e
// --no-run`), each case in a fresh process, light and dark:
//   live  a normal launch (JS boots right away, one rasterizer: WARP). The first frame is taken
//         before the host's UI thread handled a single posted message, so before JS's first
//         commit could reach the screen, then the frame after JS adopted the snapshot.
//   held  hydration held on the hardware device: the held snapshot, then `hydrate()`; no surface
//         may be rasterized again.
// The two frames must be equal pixel for pixel (RGB). The host stops at each frame
// (`<name>.wait`) and this test takes it with `app.screenshot` (the engine's probe: PrintWindow of
// the window cropped to the view); the host reports what it saw (`flicker.json`: the first frame
// was the snapshot, adoption matched with no view created, nothing rasterized again).
// Artifacts: .e2e/flicker/windows/<case>/ (first.png, hydrated.png, diff.png, report.json).
//   FLICKER_ONLY=held   only the cases whose name contains one of these (comma separated)

const here = dirname(fileURLToPath(import.meta.url));
const CASES = ['live', 'held'].flatMap((mode) =>
  ['light', 'dark'].map((scheme) => ({ name: `${mode}-${scheme}`, mode, scheme })),
);
const only = process.env.FLICKER_ONLY?.split(',').filter(Boolean);
const selected = only ? CASES.filter((c) => only.some((o) => c.name.includes(o))) : CASES;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Mean luminance 0..255 (Rec. 709) of a PNG. */
function luminance(file: string) {
  const img = PNG.sync.read(readFileSync(file));
  let sum = 0;
  for (let i = 0; i < img.data.length; i += 4)
    sum += 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2];
  return sum / Math.max(1, img.data.length / 4);
}

/** Takes every capture the host asks for (`<name>.wait`) until `done` exists; returns the names. */
async function serveCaptures(app: any, dir: string, done: string, timeoutMs = 90000): Promise<string[]> {
  const taken: string[] = [];
  const end = Date.now() + timeoutMs;
  while (!existsSync(join(dir, done))) {
    if (Date.now() > end)
      throw new Error(
        `the flicker host did not write ${done} within ${timeoutMs / 1000} s (captured: ${taken.join(', ') || 'nothing'})`,
      );
    const waiting = readdirSync(dir).filter((f) => f.endsWith('.wait'));
    for (const w of waiting) {
      const name = w.slice(0, -'.wait'.length);
      const shot: string = await app.screenshot(`flicker-${name}`);
      copyFileSync(shot, join(dir, `${name}.png`));
      rmSync(join(dir, w), { force: true });
      taken.push(name);
    }
    await pause(waiting.length ? 0 : 30);
  }
  return taken;
}

for (const c of selected) {
  test(
    `flicker windows: ${c.name}`,
    { platforms: ['windows-flicker'], timeout: 120000, video: 'off' },
    async ({ app }: any) => {
      const dir = join(here, '../.e2e/flicker/windows', c.name);
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });
      const failures: string[] = [];
      await app.open(`flicker?${new URLSearchParams({ mode: c.mode, scheme: c.scheme, out: dir })}`);
      const taken = await serveCaptures(app, dir, 'flicker.json');
      const host = JSON.parse(readFileSync(join(dir, 'flicker.json'), 'utf8'));
      failures.push(...host.failures);
      const report: any = { case: c, host, taken };
      if (taken.includes('first') && taken.includes('hydrated')) {
        // Exact (RGB): the old harness's gate, PrintWindow on both frames.
        const d = diffPNG(join(dir, 'first.png'), join(dir, 'hydrated.png'), {
          threshold: 0,
          diffPath: join(dir, 'diff.png'),
        });
        report.pixels = {
          size: [d.width, d.height],
          changed: d.changed,
          box: d.box,
          sizeMismatch: d.sizeMismatch ?? null,
        };
        if (d.changed !== 0)
          failures.push(
            `first frame != post-hydration frame: ${d.sizeMismatch ?? `${d.changed} pixels differ in ${JSON.stringify(d.box)}`}`,
          );
        const l = luminance(join(dir, 'first.png'));
        report.luminance = l;
        if (c.scheme === 'dark' ? l > 110 : l < 150)
          failures.push(`the ${c.scheme} first frame has mean luminance ${l.toFixed(0)}`);
      } else {
        failures.push(`captured ${taken.join(', ') || 'nothing'} (first and hydrated expected)`);
      }
      report.failures = failures;
      writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2));
      if (failures.length)
        throw new Error(
          `flicker windows ${c.name}:\n${failures.map((f) => `  - ${f}`).join('\n')}\n  artifacts: ${dir}`,
        );
    },
  );
}
