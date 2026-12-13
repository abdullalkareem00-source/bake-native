#!/usr/bin/env node
// Checks the rules tailwind.ts had to keep web-only (tools/css-report.json) against the rendered
// screen in Chromium: a web-only rule that matches an element on the web build draws something
// native targets skip, so the web and native screens would differ there.
//   node tools/web-only-check.ts [--dist <dir with web/index.html>] [--shots <dir>]
// Every tab of the screen is visited, in light and dark, at 390 x 844. `--shots` also writes
// web-<tab>-<scheme>.png. Exits 1 when a web-only rule matches (interaction states such as :hover
// or :focus-visible match only while that state is active, which a capture never has; rules that
// only declare transitions are skipped: they do not change a still frame).
// Playwright comes from tests/e2e (test tools are not dependencies of the example).
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const app = resolve(here, '..');
const repo = resolve(app, '../..');
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const web = join(resolve(opt('--dist', join(app, 'dist'))), 'web');
const shots = opt('--shots', null);
if (!existsSync(join(web, 'index.html'))) throw new Error(`${web}/index.html missing: bake build --target web first`);
const { chromium } = createRequire(join(repo, 'tests/e2e/package.json'))('playwright');
const report = JSON.parse(readFileSync(join(here, 'css-report.json'), 'utf8'));

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
};
const server = createServer((req, res) => {
  const file = join(web, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(web) || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
}).listen(0);
const url = `http://127.0.0.1:${(server.address() as any).port}/`;

const browser = await chromium.launch({ args: ['--force-color-profile=srgb'] });
const matches = [];
try {
  for (const scheme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      colorScheme: scheme,
    });
    await page.goto(url);
    await page.waitForSelector('[data-slot="tabs"]');
    const tabs = await page.$$eval('[role="tab"]', (els) => els.map((e) => e.textContent.trim()));
    for (const tab of tabs) {
      await page.getByRole('tab', { name: tab }).click();
      await page.mouse.move(0, 0); // no hover
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.evaluate(() => document.fonts.ready);
      const found = await page.evaluate((rules) => {
        const out = [];
        for (const r of rules) {
          if (!r.selector) continue;
          // Transitions do not change a still frame.
          if (r.ids.every((id) => id.startsWith('css-transition-property'))) continue;
          // Pseudo-elements cannot be queried: check the element that would generate them
          // (a placeholder only while it is shown, a file button only on a file input).
          const sel = r.selector
            .replace(/::placeholder\b/g, ':placeholder-shown')
            .replace(/::file-selector-button\b/g, '[type="file"]')
            .replace(/::?(selection|marker|backdrop|before|after)\b/g, '');
          let n = 0;
          try {
            n = document.querySelectorAll(sel).length;
          } catch {
            continue;
          }
          if (n) out.push({ rule: r.rule, ids: r.ids, elements: n });
        }
        return out;
      }, report.webOnly);
      for (const f of found) matches.push({ scheme, tab, ...f });
      if (shots) {
        mkdirSync(shots, { recursive: true });
        await page.screenshot({ path: join(shots, `web-${tab.toLowerCase()}-${scheme}.png`) });
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
const seen = new Map();
for (const m of matches) {
  const k = m.rule;
  if (!seen.has(k)) seen.set(k, { ...m, where: [] });
  seen.get(k).where.push(`${m.tab}/${m.scheme}`);
}
if (!seen.size) console.log(`✓ none of the ${report.webOnly.length} web-only rules matches an element of the screen`);
for (const m of seen.values())
  console.log(
    `✗ web-only rule matches ${m.elements} element(s): ${m.rule}  [${m.ids.join(', ')}]  (${m.where.join(', ')})`,
  );
process.exit(seen.size ? 1 : 0);
