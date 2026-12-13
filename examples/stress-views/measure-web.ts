// Web (Chromium) numbers for examples/stress-views: serves dist/web, opens it in Playwright's
// Chromium, and for each square count reads the app's own HUD numbers (`window.__stress`, the
// object the app also exposes to `bake inspect state stress`) plus Chromium's per-second script /
// style / layout time and JS heap from the DevTools Performance domain.
//
//   node packages/cli/dist/bake.js build --target web --root examples/stress-views
//   node examples/stress-views/measure-web.ts [--seconds 8] [--headed] [--json out.json]
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, dirname, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, 'dist/web');
// Playwright is a dependency of tests/parity (not of this example).
const { chromium } = (
  await import(pathToFileURL(createRequire(join(here, '../../tests/parity/package.json')).resolve('playwright')).href)
).default;
const argv = process.argv.slice(2);
const opt = (name, def?: any) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : def);
const seconds = Number(opt('--seconds', 8));
const counts = [600, 1200, 2400, 4800];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

const server = createServer(async (req, res) => {
  const path =
    normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '') || 'index.html';
  try {
    const body = await readFile(join(dist, path));
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise<void>((r) => {
  server.listen(0, '127.0.0.1', () => r());
});
const url = `http://127.0.0.1:${(server.address() as any).port}/`;

const browser = await chromium.launch({ headless: !argv.includes('--headed') });
const page = await browser.newPage({ viewport: { width: 400, height: 820 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
await page.goto(url);
await page.waitForSelector('[data-testid="count-2400"]');
// The rAF loop that moves 400 views a frame (the default touch motion moves only what a finger
// pushes, so it is not measured).
await page.click('[data-testid="mode-auto"]');
const metrics = async () =>
  Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));

const rows = [];
for (const n of counts) {
  await page.click(`[data-testid="count-${n}"]`);
  await page.waitForTimeout(1500);
  const m0 = await metrics();
  const f0 = await page.evaluate(() => (window as any).__stress?.frames ?? 0);
  await page.waitForTimeout(seconds * 1000);
  const m1 = await metrics();
  const s = await page.evaluate(() => ({ ...(window as any).__stress }));
  const frames = s.frames - f0;
  const per = (k) => ((m1[k] - m0[k]) * 1000) / Math.max(1, frames);
  rows.push({
    platform: `web (chromium ${browser.version()})`,
    n,
    fps: +(frames / (m1.Timestamp - m0.Timestamp)).toFixed(1),
    jsMs: +s.jsMs.toFixed(2),
    viewsPerFrame: s.viewsPerFrame,
    scriptMsPerFrame: +per('ScriptDuration').toFixed(2),
    styleMsPerFrame: +per('RecalcStyleDuration').toFixed(2),
    layoutMsPerFrame: +per('LayoutDuration').toFixed(2),
    jsHeapMB: +(m1.JSHeapUsedSize / 1048576).toFixed(1),
    nodes: m1.Nodes,
  });
  console.log(JSON.stringify(rows[rows.length - 1]));
}
if (opt('--json')) await writeFile(opt('--json'), JSON.stringify(rows, null, 2));
await browser.close();
server.close();
