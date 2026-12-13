// Chromium's padding box for unequal adjacent borders, as the reference for the hosts' tests:
//   node tests/e2e/parity5/inner-corner-probe.ts
// Renders `border-width: 2px 8px; border-radius: 10px; background-clip: padding-box` (a red
// background, a transparent border, over white) at 1x and prints the red coverage (0-255) of the
// top-left corner, x 6..15, y 0..13. Chromium shapes each axis on its own: the inner corner is the
// ellipse rx = max(0, 10 - 8) = 2, ry = max(0, 10 - 2) = 8 (CSS Backgrounds 3 §4.2).
import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 80, height: 60 }, deviceScaleFactor: 1 });
await page.setContent(`<body style="margin:0;background:white">
  <div style="width:44px;height:36px;border-style:solid;border-color:transparent;border-width:2px 8px;
    border-radius:10px;background:red;background-clip:padding-box"></div></body>`);
const png = await page.screenshot({ clip: { x: 0, y: 0, width: 60, height: 40 } });
await browser.close();
const { PNG } = await import('pngjs');
const img = PNG.sync.read(png);
const cover = (x: number, y: number) => 255 - img.data[(y * img.width + x) * 4 + 1]; // red = 255 - green
const rows: string[] = [];
for (let y = 0; y <= 13; y++) {
  const row: string[] = [];
  for (let x = 6; x <= 15; x++) row.push(String(cover(x, y)).padStart(3));
  rows.push(`y=${String(y).padStart(2)} ${row.join(' ')}`);
}
console.log('x:    ' + Array.from({ length: 10 }, (_, i) => String(i + 6).padStart(3)).join(' '));
console.log(rows.join('\n'));
