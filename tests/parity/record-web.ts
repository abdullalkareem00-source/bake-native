#!/usr/bin/env node
// Docs video of the showcase on the web at 2x (the e2e web engine records at 1x): the same tour
// as tests/e2e/showcase/showcase.e2e.ts, in WebKit, written to docs/public/videos/showcase-web.mp4.
//   node tests/parity/record-web.ts   (expects examples/showcase/dist/web; needs ffmpeg)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webkit } from 'playwright';
import { serve } from './lib/serve.ts';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const out = join(repo, 'docs/public/videos/showcase-web.mp4');
const tmp = mkdtempSync(join(tmpdir(), 'bake-web-video-'));
const { url, close } = await serve(join(repo, 'examples/showcase/dist/web'));
const browser = await webkit.launch();
const context = await browser.newContext({
  // Playwright's WebKit screencast is in CSS pixels: a 2x page is an 860 pt viewport at zoom 2
  // (layout stays 430 wide).
  viewport: { width: 860, height: 1864 },
  colorScheme: 'dark',
  recordVideo: { dir: tmp, size: { width: 860, height: 1864 } },
});
const page = await context.newPage();
await page.addInitScript(() => {
  document.addEventListener('DOMContentLoaded', () => {
    document.documentElement.style.zoom = '2';
  });
});
await page.goto(url);
await page.getByText('Portfolio').waitFor();
const pause = (ms) => page.waitForTimeout(ms);
const fling = async (dy) => {
  await page.mouse.move(430, 1200);
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, dy / 12);
    await pause(16);
  }
};
await pause(2500);
await fling(2600);
await pause(900);
await fling(2600);
await pause(1200);
await fling(-5200);
await pause(800);
for (const [label, ms] of [
  ['Gainers', 1300],
  ['Losers', 1300],
  ['All', 900],
  ['Motion', 1500],
  ['Aurora', 1000],
  ['Lagoon', 1600],
  ['Markets', 1500],
] as Array<[string, number]>) {
  await page.getByText(label, { exact: true }).first().click();
  await pause(ms);
}
await context.close();
await browser.close();
await close();
const webm = readdirSync(tmp).find((f) => f.endsWith('.webm'));
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-i',
  join(tmp, webm),
  '-c:v',
  'libx264',
  '-preset',
  'slow',
  '-crf',
  '20',
  '-pix_fmt',
  'yuv420p',
  '-movflags',
  '+faststart',
  '-an',
  out,
]);
console.log(`✓ ${out}`);
