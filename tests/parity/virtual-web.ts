#!/usr/bin/env node
// List on the web (WebKit): after scrolling anywhere in a 5,000-row list, the rows on
// screen are the right items at the right places and only a window of rows exists in the DOM.
//   node tests/parity/virtual-web.ts   (expects tests/virtual/dist/web)
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webkit } from 'playwright';
import { serve } from './lib/serve.ts';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { url, close } = await serve(resolve(repo, 'tests/virtual/dist/web'));
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 400, height: 700 } });
await page.goto(url);
await page.waitForSelector('.row');
let failures = 0;
// The page applies a scroll on its next rendering update (scroll event -> setState -> commit), so
// a fixed wait is a race on a loaded machine. Re-measure until the rows on screen are right or a
// deadline passes; a lost scroll update still fails, with the last measurement.
const DEADLINE_MS = 15000;
const measure = () =>
  page.evaluate(() => {
    const rows = [...document.querySelectorAll('.row')];
    const shown = rows
      .map((e) => ({ label: e.querySelector('.label').textContent, top: e.getBoundingClientRect().top }))
      .filter((x) => x.top > -48 && x.top < innerHeight)
      .sort((a, b) => a.top - b.top);
    const listTop = document.querySelector('.row').parentElement.parentElement.getBoundingClientRect().top + scrollY;
    return { count: rows.length, shown, listTop, scrollY };
  });
const check = (r) => {
  const expectFirst = Math.max(0, Math.floor((r.scrollY - r.listTop) / 48));
  const firstLabel = r.shown[0]?.label;
  const contiguous = r.shown.every(
    (x, i) => i === 0 || Number(x.label.slice(4)) === Number(r.shown[i - 1].label.slice(4)) + 1,
  );
  const ok = firstLabel === `Row ${expectFirst}` && contiguous && r.count < 200 && r.shown.length >= 14;
  return { ok, expectFirst, firstLabel, contiguous };
};
for (const y of [0, 4800, 120000, 239000, 13]) {
  const t0 = Date.now();
  await page.evaluate((y) => window.scrollTo(0, y), y);
  let r, c;
  for (;;) {
    r = await measure();
    c = check(r);
    if (c.ok || Date.now() - t0 > DEADLINE_MS) break;
    await new Promise((d) => setTimeout(d, 50));
  }
  if (!c.ok) failures++;
  console.log(
    `${c.ok ? '✓' : '✗'} y=${y}: ${r.count} rows in the DOM, first on screen ${c.firstLabel} (expected Row ${c.expectFirst}), ${r.shown.length} on screen, contiguous ${c.contiguous} (${Date.now() - t0} ms)`,
  );
}
// After recycling, a parent update must still render current items in their slots.
await page.getByRole('button', { name: 'all', exact: true }).click();
await page.waitForFunction(() => {
  const row = [...document.querySelectorAll('.row')].find((el) => el.querySelector('.label').textContent === 'Row 0');
  return row?.querySelector('.value').textContent === '1';
});
await page.getByRole('button', { name: 'first', exact: true }).click();
await page.waitForFunction(() => {
  const row = [...document.querySelectorAll('.row')].find((el) => el.querySelector('.label').textContent === 'Row 0');
  return row?.querySelector('.value').textContent === '2';
});
// Giving List a height switches from the document to an independent scroll area.
// The complete range must be available immediately, including rows not mounted yet.
const toggle = page.getByRole('button', { name: 'toggle height' });
await toggle.click();
const list = page.locator('[data-bake-virtual]');
await page.waitForFunction(() => document.querySelector('[data-bake-virtual]')?.clientHeight === 240);
await list.evaluate((el) => { el.scrollTop = el.scrollHeight; });
await page.waitForFunction(() => {
  const row = document.querySelector('.row[data-index="4999"]');
  return row?.querySelector('.label')?.textContent === 'Row 4999'
    && row.querySelector('.value')?.textContent === '5000'
    && Math.abs(row.getBoundingClientRect().bottom - row.closest('[data-bake-virtual]')!.getBoundingClientRect().bottom) < 1;
});
await toggle.click();
await page.waitForFunction(() => document.querySelector('[data-bake-virtual]')?.clientHeight === 5000 * 48);
await page.evaluate(() => window.scrollTo(0, 4800));
await page.waitForFunction(() => !!document.querySelector('.row[data-index="100"]'));
console.log('✓ List can switch between page scrolling and a fixed-height viewport');
await browser.close();
await close();
process.exit(failures ? 1 : 0);
