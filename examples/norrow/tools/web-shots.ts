#!/usr/bin/env node
// Screenshots of every Norrow screen from the web build (dist/web), light and dark, in Chromium:
//   node examples/norrow/tools/web-shots.ts [outDir]   (default: examples/norrow/screenshots)
// Serves dist/web from a throwaway local server, opens it at an iPhone-sized viewport (390 x 844,
// 3x) and taps through the tabs, the states and the sheets as a user would.
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const app = resolve(here, '..');
const dist = join(app, 'dist/web');
const out = resolve(process.argv[2] ?? join(app, 'screenshots'));
const require = createRequire(join(app, '../../tests/e2e/package.json'));
const { chromium } = require('playwright');
mkdirSync(out, { recursive: true });

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.ttf': 'font/ttf',
};
const server = createServer((req, res) => {
  const path = join(dist, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!path.startsWith(dist) || !existsSync(path)) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
  res.end(readFileSync(path));
});
await new Promise<void>((r) => {
  server.listen(0, '127.0.0.1', () => r());
});
const url = `http://127.0.0.1:${(server.address() as any).port}/`;

const browser = await chromium.launch();
for (const scheme of ['light', 'dark']) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: Number(process.env.SCALE ?? 3),
    colorScheme: scheme,
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // A virtual clock: loading, refresh and the live delivery are fast-forwarded.
  await page.clock.install();
  await page.goto(url);
  await page.waitForSelector('.tabs');
  const tab = (name) => page.locator('.tab', { hasText: name }).click();
  const header = (name) => page.locator('header button', { hasText: name }).click();
  const shot = async (name) => {
    await page.clock.runFor(400);
    await page.screenshot({ path: join(out, `web-${name}-${scheme}.png`) });
  };
  await shot('shop');
  await header('Refresh');
  await shot('shop-refreshing');
  await page.clock.runFor(1500);
  await tab('Browse');
  await page.clock.runFor(100);
  await shot('browse-loading');
  await page.clock.runFor(1000);
  await shot('browse');
  await page.locator('.field').fill('zzz');
  await shot('browse-empty');
  await page.locator('.field').fill('');
  await page.locator('.row').first().click();
  await shot('product');
  await page.locator('dialog [role=button]', { hasText: 'Add to bag' }).click();
  await header('Bag');
  await shot('bag');
  await page.locator('dialog .remove').first().click();
  await shot('bag-empty');
  await page.locator('dialog [role=button]', { hasText: 'Browse products' }).click();
  await page.clock.runFor(1000);
  await tab('Orders');
  await shot('orders');
  await page.locator('[role=button]', { hasText: 'Track live' }).click();
  await shot('orders-locating');
  await page.clock.runFor(1600);
  for (let i = 0; i < 24; i++) await page.clock.runFor(1000);
  await shot('orders-live');
  for (let i = 0; i < 17; i++) await page.clock.runFor(1000);
  await shot('orders-lost');
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  }
  await page.close();
}
await browser.close();
server.close();
console.log('screenshots ->', out);
